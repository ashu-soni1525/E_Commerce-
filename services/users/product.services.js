const mongoose = require('mongoose')
const _ = require('lodash')

const { responseData } = require('../../helpers/responseData')
const Category = require('../../models/category.model')
const Product = require('../../models/product.model')
const Brand = require('../../models/brand.model')
const helper = require('../../helpers/helper')

const MEDIA_BASE = process.env.AWS_MEDIA_URL || process.env.IMAGE_PATH || ''

module.exports = {
  productDetails: async (req, res) => {
    try {
      let { id } = req.params

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.json(responseData('INVALID_PRODUCT_ID', {}, req, false))
      }

      let queryResult = await Product.aggregate([
        { $match: { _id: mongoose.Types.ObjectId(id), status: 'active' } },
        {
          $lookup: {
            from: 'brands',
            localField: 'brandId',
            foreignField: '_id',
            as: 'brand'
          }
        },
        { $unwind: '$brand' },
        {
          $match: {
            'brand.status': 'active',
            'brand.deletedAt': null
          }
        },
        {
          $addFields: {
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
        },
        {
          $lookup: {
            from: 'warehousestocks',
            let: { prodId: '$_id', productType: '$type' },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [
                      { $eq: ['$productId', '$$prodId'] },
                      { $eq: ['$$productType', 'simple'] }
                    ]
                  }
                }
              },
              {
                $group: {
                  _id: null,
                  sumStock: { $sum: '$stock' },
                  sumReserved: { $sum: '$reservedStock' },
                  sumAllocated: { $sum: '$allocatedStock' }
                }
              },
              {
                $project: {
                  _id: 0,
                  totalStock: {
                    $max: [
                      0,
                      {
                        $subtract: [
                          '$sumStock',
                          { $add: ['$sumReserved', '$sumAllocated'] }
                        ]
                      }
                    ]
                  }
                }
              }
            ],
            as: 'simpleProductStock'
          }
        },
        {
          $addFields: {
            stock: {
              $ifNull: [
                { $arrayElemAt: ['$simpleProductStock.totalStock', 0] },
                0
              ]
            }
          }
        },
        {
          $lookup: {
            from: 'variants',
            let: { productId: '$_id', productType: '$type' },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [
                      { $eq: ['$productId', '$$productId'] },
                      { $ne: ['$$productType', 'simple'] },
                      { $eq: ['$status', 'active'] }
                    ]
                  }
                }
              },
              {
                $addFields: {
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
              },
              {
                $lookup: {
                  from: 'warehousestocks',
                  localField: '_id',
                  foreignField: 'variantId',
                  as: 'variantStockData'
                }
              },
              {
                $addFields: {
                  stock: {
                    $max: [
                      0,
                      {
                        $subtract: [
                          { $sum: '$variantStockData.stock' },
                          {
                            $add: [
                              { $sum: '$variantStockData.reservedStock' },
                              { $sum: '$variantStockData.allocatedStock' }
                            ]
                          }
                        ]
                      }
                    ]
                  }
                }
              },
              {
                $lookup: {
                  from: 'reviews',
                  localField: '_id',
                  foreignField: 'variantId',
                  pipeline: [
                    {
                      $lookup: {
                        from: 'users',
                        localField: 'userId',
                        foreignField: '_id',
                        as: 'user'
                      }
                    },
                    { $unwind: '$user' },
                    {
                      $project: {
                        rating: 1,
                        review: 1,
                        createdAt: 1,
                        'user.fullName': 1
                      }
                    }
                  ],
                  as: 'reviews'
                }
              },
              {
                $lookup: {
                  from: 'attributes',
                  localField: 'attributes.attributeId',
                  foreignField: '_id',
                  as: 'attributeDetails'
                }
              },
              {
                $addFields: {
                  attributes: {
                    $map: {
                      input: '$attributes',
                      as: 'attr',
                      in: {
                        $mergeObjects: [
                          '$$attr',
                          {
                            name: {
                              $arrayElemAt: [
                                '$attributeDetails.name',
                                {
                                  $indexOfArray: [
                                    '$attributeDetails._id',
                                    '$$attr.attributeId'
                                  ]
                                }
                              ]
                            }
                          }
                        ]
                      }
                    }
                  }
                }
              },
              {
                $project: {
                  attributeDetails: 0,
                  variantStockData: 0
                }
              }
            ],
            as: 'variants'
          }
        },
        {
          $addFields: {
            variants: {
              $cond: [{ $eq: ['$type', 'variable'] }, '$variants', '$$REMOVE']
            }
          }
        },
        {
          $project: {
            simpleProductStock: 0
          }
        },
        {
          $lookup: {
            from: 'reviews',
            let: { prodId: '$_id', prodType: '$type' },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [
                      { $eq: ['$productId', '$$prodId'] },
                      { $eq: ['$variantId', null] },
                      { $eq: ['$$prodType', 'simple'] }
                    ]
                  }
                }
              },
              {
                $lookup: {
                  from: 'users',
                  localField: 'userId',
                  foreignField: '_id',
                  as: 'user'
                }
              },
              { $unwind: '$user' },
              {
                $project: {
                  rating: 1,
                  review: 1,
                  createdAt: 1,
                  'user.fullName': 1
                }
              }
            ],
            as: 'reviews'
          }
        }
      ])

      if (!queryResult || !queryResult.length) {
        return res.json(responseData('PRODUCT_NOT_FOUND', {}, req, false))
      }

      return res.json(responseData('PRODUCT_DETAILS', queryResult, req, true))
    } catch (error) {
      console.log('error', error)
      return res.json(responseData('ERROR_OCCUR', error.message, req, false))
    }
  },
  productList: async (req, res) => {
    try {
      let {
        category,
        categoryId,
        search,
        price_min,
        price_max,
        sort,
        page,
        pageSize
      } = req.query

      category = helper.escapeRegExp(category)
      search = helper.escapeRegExp(search)
      sort = helper.escapeRegExp(sort)

      if (categoryId && !mongoose.Types.ObjectId.isValid(categoryId)) {
        return res.json(responseData('INVALID_CATEGORY_ID', {}, req, false))
      }

      let filter = {}

      if (price_min || price_max) {
        filter.price = {}
        if (price_min !== undefined) filter.price.$gte = Number(price_min) || 0
        if (price_max !== undefined) filter.price.$lte = Number(price_max) || 0
      }

      if (search) {
        filter.$or = [
          { title: { $regex: search, $options: 'i' } },
          { brandName: { $regex: search, $options: 'i' } },
          { description: { $regex: search, $options: 'i' } },
          { categoryName: { $regex: search, $options: 'i' } }
        ]
      }

      let sortCriteria = null

      switch (sort) {
        case 'popularity':
          sortCriteria = {
            'rating.rating': -1,
            'rating.totalReviews': -1,
            _id: 1
          }
          break
        case 'priceAsc':
          sortCriteria = { price: 1, _id: 1 }
          break
        case 'priceDesc':
          sortCriteria = { price: -1, _id: 1 }
          break
        case 'rating':
          sortCriteria = { 'rating.rating': -1, _id: 1 }
          break
        default:
          sortCriteria = {
            'rating.rating': -1,
            'rating.totalReviews': -1,
            _id: 1
          }
      }

      pageSize = Number(pageSize) || 10
      page = Number(page) || 1
      const skip = (page - 1) * pageSize

      let categoryMatch = { status: 'active' }

      if (category) categoryMatch.name = { $regex: category, $options: 'i' }
      if (categoryId) categoryMatch._id = mongoose.Types.ObjectId(categoryId)

      let pipeline = [
        { $match: categoryMatch },

        {
          $graphLookup: {
            from: 'categories',
            startWith: '$_id',
            connectFromField: '_id',
            connectToField: 'parentId',
            as: 'descendants'
          }
        },
        {
          $project: {
            allCategories: { $concatArrays: [['$_id'], '$descendants._id'] }
          }
        },

        {
          $lookup: {
            from: 'products',
            let: { categoryIds: '$allCategories' },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [
                      { $in: ['$categoryId', '$$categoryIds'] },
                      { $eq: ['$status', 'active'] }
                    ]
                  }
                }
              }
            ],
            as: 'products'
          }
        },
        { $unwind: '$products' },
        { $replaceRoot: { newRoot: '$products' } },
        {
          $group: {
            _id: '$_id',
            doc: { $first: '$$ROOT' }
          }
        },
        { $replaceRoot: { newRoot: '$doc' } },
        {
          $lookup: {
            from: 'brands',
            localField: 'brandId',
            foreignField: '_id',
            as: 'brand'
          }
        },
        {
          $match: {
            'brand.status': 'active',
            'brand.deletedAt': null
          }
        },
        {
          $addFields: {
            brandName: { $arrayElemAt: ['$brand.name', 0] }
          }
        },

        {
          $lookup: {
            from: 'categories',
            localField: 'categoryId',
            foreignField: '_id',
            as: 'category'
          }
        },
        {
          $addFields: {
            categoryName: { $arrayElemAt: ['$category.name', 0] }
          }
        },

        {
          $lookup: {
            from: 'variants',
            let: { productId: '$_id' },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [
                      { $eq: ['$productId', '$$productId'] },
                      { $eq: ['$status', 'active'] } // ADD THIS
                    ]
                  }
                }
              }
            ],
            as: 'variants'
          }
        },

        {
          $match: {
            $expr: {
              $or: [
                { $eq: ['$type', 'simple'] },
                {
                  $and: [
                    { $eq: ['$type', 'variable'] },
                    { $gt: [{ $size: '$variants' }, 0] }
                  ]
                }
              ]
            }
          }
        },

        {
          $addFields: {
            isVariable: { $eq: ['$type', 'variable'] },

            discountPercent: {
              $cond: [
                { $eq: ['$type', 'variable'] },
                { $arrayElemAt: ['$variants.discountPercent', 0] },
                '$discountPercent'
              ]
            },

            isReturnable: {
              $cond: [
                { $eq: ['$type', 'variable'] },
                { $arrayElemAt: ['$variants.isReturnable', 0] },
                '$isReturnable'
              ]
            },
            returnWindow: {
              $cond: [
                { $eq: ['$type', 'variable'] },
                { $arrayElemAt: ['$variants.returnWindow', 0] },
                '$returnWindow'
              ]
            },

            firstVariantId: {
              $cond: [
                { $eq: ['$type', 'variable'] },
                { $arrayElemAt: ['$variants._id', 0] },
                null
              ]
            },

            mrp: {
              $cond: [
                { $eq: ['$type', 'variable'] },
                { $arrayElemAt: ['$variants.mrp', 0] },
                '$mrp'
              ]
            },

            variantImage: {
              $cond: [
                { $eq: ['$type', 'variable'] },
                {
                  $map: {
                    input: { $arrayElemAt: ['$variants.images', 0] },
                    as: 'img',
                    in: { $concat: [MEDIA_BASE, '$$img'] }
                  }
                },
                ['$heroImage']
              ]
            },

            price: {
              $cond: [
                { $eq: ['$type', 'variable'] },
                { $arrayElemAt: ['$variants.price', 0] },
                '$price'
              ]
            },
            productRatingObj: {
              $cond: [
                { $eq: ['$type', 'simple'] },
                '$rating',
                { $arrayElemAt: ['$variants.rating', 0] }
              ]
            }
          }
        },

        {
          $lookup: {
            from: 'warehousestocks',
            let: {
              prodId: '$_id',
              variantId: '$firstVariantId'
            },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $or: [
                      {
                        $and: [
                          { $ne: ['$$variantId', null] },
                          { $eq: ['$variantId', '$$variantId'] }
                        ]
                      },
                      {
                        $and: [
                          { $eq: ['$$variantId', null] },
                          { $eq: ['$productId', '$$prodId'] }
                        ]
                      }
                    ]
                  }
                }
              },
              {
                $group: {
                  _id: null,
                  sumStock: { $sum: '$stock' },
                  sumReserved: { $sum: '$reservedStock' },
                  sumAllocated: { $sum: '$allocatedStock' }
                }
              },
              {
                $project: {
                  _id: 0,
                  totalStock: {
                    $max: [
                      0,
                      {
                        $subtract: [
                          '$sumStock',
                          { $add: ['$sumReserved', '$sumAllocated'] }
                        ]
                      }
                    ]
                  }
                }
              }
            ],
            as: 'stockData'
          }
        },

        {
          $addFields: {
            stocks: {
              $ifNull: [{ $arrayElemAt: ['$stockData.totalStock', 0] }, 0]
            }
          }
        },

        {
          $project: {
            variants: 0,
            brand: 0,
            category: 0,
            allCategories: 0,
            descendants: 0,
            stockData: 0
            // productRatingObj: 0
          }
        }
      ]

      if (!_.isEmpty(filter)) {
        pipeline.push({ $match: filter })
      }

      pipeline.push({
        $facet: {
          product: [
            { $sort: sortCriteria },
            { $skip: skip },
            { $limit: pageSize },

            {
              $project: {
                _id: 1,
                title: 1,
                slug: 1,
                type: 1,
                firstVariantId: 1,
                merchantId: 1,
                price: 1,
                mrp: 1,
                discountPercent: 1,
                brandName: 1,
                categoryName: 1,
                'rating.rating': '$productRatingObj.rating',
                'rating.totalReviews': '$productRatingObj.totalReviews',
                returnable: {
                  $cond: [
                    { $eq: ['$type', 'simple'] },
                    '$returnable',
                    '$isReturnable'
                  ]
                },
                replaceable: {
                  $cond: [{ $eq: ['$type', 'simple'] }, '$replaceable', null]
                },
                returnWindow: 1,
                stocks: 1,
                detailLink: {
                  $concat: ['/products/', { $toString: '$_id' }]
                },
                variantImage: {
                  $map: {
                    input: '$variantImage',
                    as: 'img',
                    in: {
                      $cond: [
                        { $eq: ['$$img', ''] },
                        '',
                        { $concat: [MEDIA_BASE, '$$img'] }
                      ]
                    }
                  }
                },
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

          totalCount: [{ $count: 'count' }]
        }
      })

      let result = await Category.aggregate(pipeline)

      queryResult = {
        page,
        pageSize,
        totalCount: result[0].totalCount[0] ? result[0].totalCount[0].count : 0,
        product: result[0].product
      }

      if (!queryResult || queryResult.totalCount === 0) {
        return res.json(responseData('LIST_EMPTY', [], req, true))
      }

      return res.json(responseData('PRODUCT_LIST', queryResult, req, true))
    } catch (error) {
      console.log('error', error)
      return res.json(responseData('ERROR_OCCUR', error.message, req, false))
    }
  },
  similarProducts: async (req, res) => {
    try {
      let { categoryId, productId } = req.params

      if (!mongoose.Types.ObjectId.isValid(categoryId)) {
        return res.json(responseData('INVALID_CATEGORY_ID', {}, req, false))
      }
      if (!mongoose.Types.ObjectId.isValid(productId)) {
        return res.json(responseData('INVALID_PRODUCT_ID', {}, req, false))
      }

      let queryResult = await Category.aggregate([
        {
          $match: { _id: new mongoose.Types.ObjectId(categoryId) }
        },
        {
          $graphLookup: {
            from: 'categories',
            startWith: '$_id',
            connectFromField: '_id',
            connectToField: 'parentId',
            as: 'descendants'
          }
        },
        {
          $project: {
            allCategories: { $concatArrays: [['$_id'], '$descendants._id'] }
          }
        },

        {
          $lookup: {
            from: 'products',
            let: {
              categoryIds: '$allCategories',
              currentProductId: new mongoose.Types.ObjectId(productId)
            },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [
                      { $in: ['$categoryId', '$$categoryIds'] },
                      { $ne: ['$_id', '$$currentProductId'] },
                      { $eq: ['$status', 'active'] }
                    ]
                  }
                }
              }
            ],
            as: 'products'
          }
        },
        { $unwind: '$products' },
        { $replaceRoot: { newRoot: '$products' } },
        {
          $group: {
            _id: '$_id',
            doc: { $first: '$$ROOT' }
          }
        },
        { $replaceRoot: { newRoot: '$doc' } },
        {
          $lookup: {
            from: 'brands',
            localField: 'brandId',
            foreignField: '_id',
            as: 'brand'
          }
        },
        {
          $match: {
            'brand.status': 'active',
            'brand.deletedAt': null
          }
        },
        {
          $addFields: {
            brandName: { $arrayElemAt: ['$brand.name', 0] }
          }
        },

        {
          $lookup: {
            from: 'categories',
            localField: 'categoryId',
            foreignField: '_id',
            as: 'category'
          }
        },
        {
          $addFields: {
            categoryName: { $arrayElemAt: ['$category.name', 0] }
          }
        },

        {
          $lookup: {
            from: 'variants',
            let: { productId: '$_id' },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [
                      { $eq: ['$productId', '$$productId'] },
                      { $eq: ['$status', 'active'] } // ADD THIS
                    ]
                  }
                }
              }
            ],
            as: 'variants'
          }
        },

        {
          $match: {
            $expr: {
              $or: [
                { $eq: ['$type', 'simple'] },
                {
                  $and: [
                    { $eq: ['$type', 'variable'] },
                    { $gt: [{ $size: '$variants' }, 0] }
                  ]
                }
              ]
            }
          }
        },

        {
          $addFields: {
            isVariable: { $eq: ['$type', 'variable'] },

            discountPercent: {
              $cond: [
                { $eq: ['$type', 'variable'] },
                { $arrayElemAt: ['$variants.discountPercent', 0] },
                '$discountPercent'
              ]
            },

            isReturnable: {
              $cond: [
                { $eq: ['$type', 'variable'] },
                { $arrayElemAt: ['$variants.isReturnable', 0] },
                '$isReturnable'
              ]
            },
            returnWindow: {
              $cond: [
                { $eq: ['$type', 'variable'] },
                { $arrayElemAt: ['$variants.returnWindow', 0] },
                '$returnWindow'
              ]
            },

            firstVariantId: {
              $cond: [
                { $eq: ['$type', 'variable'] },
                { $arrayElemAt: ['$variants._id', 0] },
                null
              ]
            },

            mrp: {
              $cond: [
                { $eq: ['$type', 'variable'] },
                { $arrayElemAt: ['$variants.mrp', 0] },
                '$mrp'
              ]
            },

            variantImage: {
              $cond: [
                { $eq: ['$type', 'variable'] },
                {
                  $map: {
                    input: { $arrayElemAt: ['$variants.images', 0] },
                    as: 'img',
                    in: { $concat: [MEDIA_BASE, '$$img'] }
                  }
                },
                ['$heroImage']
              ]
            },

            price: {
              $cond: [
                { $eq: ['$type', 'variable'] },
                { $arrayElemAt: ['$variants.price', 0] },
                '$price'
              ]
            },
            productRatingObj: {
              $cond: [
                { $eq: ['$type', 'simple'] },
                '$rating',
                { $arrayElemAt: ['$variants.rating', 0] }
              ]
            }
          }
        },

        {
          $lookup: {
            from: 'warehousestocks',
            let: {
              prodId: '$_id',
              variantId: '$firstVariantId'
            },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $or: [
                      {
                        $and: [
                          { $ne: ['$$variantId', null] },
                          { $eq: ['$variantId', '$$variantId'] }
                        ]
                      },
                      {
                        $and: [
                          { $eq: ['$$variantId', null] },
                          { $eq: ['$productId', '$$prodId'] }
                        ]
                      }
                    ]
                  }
                }
              },
              {
                $group: {
                  _id: null,
                  sumStock: { $sum: '$stock' },
                  sumReserved: { $sum: '$reservedStock' },
                  sumAllocated: { $sum: '$allocatedStock' }
                }
              },
              {
                $project: {
                  _id: 0,
                  totalStock: {
                    $max: [
                      0,
                      {
                        $subtract: [
                          '$sumStock',
                          { $add: ['$sumReserved', '$sumAllocated'] }
                        ]
                      }
                    ]
                  }
                }
              }
            ],
            as: 'stockData'
          }
        },

        {
          $addFields: {
            stocks: {
              $ifNull: [{ $arrayElemAt: ['$stockData.totalStock', 0] }, 0]
            }
          }
        },

        {
          $project: {
            variants: 0,
            brand: 0,
            category: 0,
            allCategories: 0,
            descendants: 0,
            stockData: 0
            // productRatingObj: 0
          }
        },
        {
          $facet: {
            product: [
              // { $sort: sortCriteria },
              // { $skip: skip },
              // { $limit: pageSize },

              {
                $project: {
                  _id: 1,
                  title: 1,
                  slug: 1,
                  type: 1,
                  firstVariantId: 1,
                  price: 1,
                  mrp: 1,
                  discountPercent: 1,
                  brandName: 1,
                  categoryName: 1,
                  'rating.rating': '$productRatingObj.rating',
                  'rating.totalReviews': '$productRatingObj.totalReviews',
                  returnable: {
                    $cond: [
                      { $eq: ['$type', 'simple'] },
                      '$returnable',
                      '$isReturnable'
                    ]
                  },
                  replaceable: {
                    $cond: [{ $eq: ['$type', 'simple'] }, '$replaceable', null]
                  },
                  returnWindow: 1,
                  stocks: 1,
                  detailLink: {
                    $concat: ['/products/', { $toString: '$_id' }]
                  },
                  variantImage: {
                    $map: {
                      input: '$variantImage',
                      as: 'img',
                      in: {
                        $cond: [
                          { $eq: ['$$img', ''] },
                          '',
                          { $concat: [MEDIA_BASE, '$$img'] }
                        ]
                      }
                    }
                  },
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

            totalCount: [{ $count: 'count' }]
          }
        }
      ])

      if (!queryResult || queryResult.length === 0) {
        return res.json(responseData('PRODUCT_LIST_EMPTY', [], req, true))
      }

      return res.json(responseData('PRODUCT_LIST', queryResult, req, true))
    } catch (error) {
      console.log('error', error)
      return res.json(responseData('ERROR_OCCUR', error.message, req, false))
    }
  },
  suggest: async (req, res) => {
    try {
      let { q, limit } = req.query

      q = helper.escapeRegExp(q.trim())
      limit = Number(limit) || 5

      if (!q || q.length == 0) {
        return res.json(responseData('LIST_EMPTY', {}, req, false))
      }

      q = new RegExp(q)

      const [product, category, brand] = await Promise.all([
        Product.aggregate([
          {
            $match: {
              title: { $regex: q, $options: 'i' },
              status: 'active'
            }
          },
          { $limit: limit },
          {
            $project: {
              title: 1,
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
        ]),
        Category.aggregate([
          {
            $match: {
              name: { $regex: q, $options: 'i' },
              status: 'active'
            }
          },
          { $limit: limit },
          {
            $project: {
              name: 1,
              image: {
                $cond: [
                  { $eq: ['$image', ''] },
                  '',
                  { $concat: [MEDIA_BASE, '$image'] }
                ]
              }
            }
          }
        ]),
        Brand.aggregate([
          {
            $match: {
              name: { $regex: q, $options: 'i' },
              status: 'active'
            }
          },
          { $limit: limit },
          {
            $project: {
              name: 1,
              image: {
                $cond: [
                  { $eq: ['$image', ''] },
                  '',
                  { $concat: [MEDIA_BASE, '$image'] }
                ]
              }
            }
          }
        ])
      ])

      return res.json(
        responseData('GET_LIST', { product, category, brand }, req, true)
      )
    } catch (error) {
      console.log('error', error)
      return res.json(responseData('ERROR_OCCUR', error.message, req, false))
    }
  }
}
