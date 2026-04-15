const { responseData } = require('../../helpers/responseData')
const Category = require('../../models/category.model')
const { handleListRequest } = require('../../helpers/helper')

const MEDIA_BASE = process.env.AWS_MEDIA_URL || process.env.IMAGE_PATH || ''

module.exports = {
  getData: async (req, res) => {
    try {
      const queryResult = await Category.aggregate([
        {
          $match: {
            status: 'active',
            level: 0
          }
        },
        { $sample: { size: 6 } },
        {
          $project: {
            _id: 1,
            name: 1,
            image: 1
          }
        },
        {
          $addFields: {
            file: {
              $cond: [
                { $eq: ['$image', ''] },
                '',
                { $concat: [MEDIA_BASE, '$image'] }
              ]
            }
          }
        },
        { $unset: ['image'] },
        {
          $facet: {
            categories: [{ $limit: 6 }],

            products: [
              {
                $lookup: {
                  from: 'products',
                  pipeline: [
                    { $sample: { size: 6 } },
                    {
                      $project: {
                        _id: 1,
                        title: 1,
                        description: 1,
                        type: 1,
                        price: 1,
                        discountPercent: 1,
                        images: {
                          $map: {
                            input: '$images',
                            as: 'img',
                            in: {
                              $cond: [
                                { $eq: ['$$img', ''] },
                                '',
                                { $concat: [MEDIA_BASE, '$$img'] }
                              ]
                            }
                          }
                        }
                      }
                    }
                  ],
                  as: 'products'
                }
              },
              { $project: { products: 1, _id: 0 } }
            ]
          }
        },
        {
          $project: {
            categories: 1,
            products: { $arrayElemAt: ['$products.products', 0] },
            trending: []
          }
        }
      ])

      const response =
        queryResult.length > 0
          ? queryResult
          : constant.staticResponseForEmptyResult

      return res.json(responseData('GET_LIST', response, req, true))
    } catch (error) {
      console.log('listBanner error:', error)
      return res.json(responseData('ERROR_OCCUR', error.message, req, false))
    }
  }
}
