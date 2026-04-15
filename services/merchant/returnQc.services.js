const mongoose = require('mongoose')
const Return = require('../../models/return.model')
const Order = require('../../models/order.model')

const returnEvents = require('../../events/return.events')

const MEDIA_BASE = process.env.AWS_MEDIA_URL || process.env.IMAGE_PATH || ''

module.exports = {
  processReturnQc: async ({
    returnId,
    qcStatus,
    productId,
    variantId,
    adminId
  }) => {
    const session = await mongoose.startSession()

    try {
      session.startTransaction()

      const ret = await Return.findById(returnId, {
        items: {
          $elemMatch: {
            productId,
            variantId
          }
        }
      }).session(session)
      if (!ret) throw new Error('RETURN_NOT_FOUND')

      // 🔒 Safety check
      // const refundableItems = ret.items.filter(
      //   (i) => i.status === 'REFUND_INITIATED'
      // )

      const refundableItems = ret.items.filter((i) => i.status === 'REQUESTED')

      if (!refundableItems.length) throw new Error('NO_ITEMS_PENDING_QC')

      await Promise.all([
        Return.findOneAndUpdate(
          {
            _id: returnId,
            'items.productId': productId,
            'items.variantId': variantId
          },
          {
            $set: {
              'items.$.qcStatus': qcStatus,
              'items.$.status': qcStatus === 'PASSED' ? 'APPROVED' : 'FAILED',
              // Optionally update the top-level return status
              status: qcStatus === 'PASSED' ? 'requested' : 'PENDING'
            },
            $push: {
              'items.$.statusHistory': {
                status: qcStatus === 'PASSED' ? 'APPROVED' : 'FAILED',
                updatedAt: new Date()
              }
            }
          },
          {
            session
          }
        ),

        // 🔁 Update order snapshot
        Order.updateOne(
          { _id: ret.subOrderId },
          {
            $set: {
              'items.$[i].return.returnStatus':
                qcStatus === 'PASSED' ? 'completed' : 'pending'
            }
          },
          {
            arrayFilters: [{ 'i.return.returnId': ret._id }],
            session
          }
        )
      ])

      await session.commitTransaction()
      session.endSession()

      // 🔔 DOMAIN EVENT — QC RESULT FINALIZED
      returnEvents.returnStatusUpdated({
        returnId: ret._id,
        status: ret.status.toUpperCase(),
        userId: ret.userId,
        merchantId: ret.merchantId
      })

      return {
        returnId: ret._id,
        qcStatus,
        status: ret.status
      }
    } catch (err) {
      await session.abortTransaction()
      session.endSession()
      throw err
    }
  },
  returnList: async (data) => {
    try {
      let { searchTerm, page, pageSize, skip, merchantId, startDate, endDate } =
        data

      const queryResult = await Return.aggregate([
        // {
        //   $match: {
        //     status: 'requested'
        //   }
        // },
        searchTerm
          ? {
              $match: {
                'items.productName': {
                  $regex: searchTerm,
                  $options: 'i'
                }
              }
            }
          : { $match: { $expr: { $eq: [true, true] } } },
        {
          $unwind: '$items'
        },
        ...(startDate || endDate
          ? [
              {
                $match: {
                  updatedAt: {
                    ...(startDate ? { $gte: new Date(startDate) } : {}),
                    ...(endDate ? { $lte: new Date(endDate) } : {})
                  }
                }
              }
            ]
          : []),

        // {
        //   $match: {
        //     'items.status': 'REQUESTED'
        //   }
        // },
        {
          $sort: {
            updatedAt: 1
          }
        },

        {
          $lookup: {
            from: 'products',
            localField: 'items.productId',
            foreignField: '_id',
            as: 'productData'
          }
        },
        {
          $set: {
            'items.merchantId': {
              $arrayElemAt: ['$productData.merchantId', 0]
            }
          }
        },
        {
          $match: {
            'items.merchantId': mongoose.Types.ObjectId(merchantId)
          }
        },
        {
          $group: {
            _id: '$_id',
            status: { $first: '$status' },
            items: { $push: '$items' },
            updatedAt: { $first: '$updatedAt' },
            userId: { $first: '$userId' }
          }
        },
        {
          $lookup: {
            from: 'users',
            localField: 'userId',
            foreignField: '_id',
            as: 'userData'
          }
        },
        {
          $facet: {
            metadata: [{ $count: 'totalDocs' }],
            data: [
              { $skip: skip },
              { $limit: pageSize },
              {
                $project: {
                  items: {
                    $map: {
                      input: '$items',
                      as: 'item',
                      in: {
                        $mergeObjects: [
                          '$$item',
                          {
                            returnId: '$_id',
                            fullName: {
                              $arrayElemAt: ['$userData.fullName', 0]
                            },
                            date: '$updatedAt',
                            image: {
                              $cond: {
                                if: {
                                  $eq: [{ $type: '$$item.image' }, 'string']
                                },
                                then: {
                                  // $concat: [MEDIA_BASE, '$$item.image']

                                  $cond: [
                                    {
                                      $regexMatch: {
                                        input: '$$item.image',
                                        regex: /^https?:\/\//
                                      }
                                    },
                                    '$$item.image',
                                    { $concat: [MEDIA_BASE, '$$item.image'] }
                                  ]
                                },
                                else: '$$item.image'
                              }
                            },
                            images: {
                              $cond: {
                                if: {
                                  $eq: [{ $type: '$$item.images' }, 'array']
                                },
                                then: {
                                  $map: {
                                    input: '$$item.images',
                                    as: 'img',
                                    // in: { $concat: [MEDIA_BASE, '$$img'] }
                                    in: {
                                      $cond: [
                                        {
                                          $regexMatch: {
                                            input: '$$img',
                                            regex: /^https?:\/\//
                                          }
                                        },
                                        '$$img',
                                        { $concat: [MEDIA_BASE, '$$img'] }
                                      ]
                                    }
                                  }
                                },
                                else: '$$item.images'
                              }
                            }
                          }
                        ]
                      }
                    }
                  }
                }
              },
              { $unwind: '$items' },
              { $replaceRoot: { newRoot: '$items' } }
            ]
          }
        },
        {
          $project: {
            totalDocs: {
              $ifNull: [{ $arrayElemAt: ['$metadata.totalDocs', 0] }, 0]
            },
            page: { $literal: Math.floor(skip / pageSize) + 1 },
            pageSize: { $literal: pageSize },
            docs: '$data'
          }
        }
      ])

      return queryResult
    } catch (err) {
      throw err
    }
  }
}
