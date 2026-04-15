// const { responseData } = require('../../helpers/responseData')
// const Category = require('../../models/category.model')

// const toImage = (img) => {
//   if (!img) return ''

//   const isAbsolute = /^https?:\/\//.test(img)
//   if (isAbsolute) return img

//   let base = process.env.AWS_MEDIA_URL || process.env.IMAGE_PATH || ''

//   // cleanup
//   if (!base || base === 'undefined' || base === 'null') base = ''

//   return base ? base.replace(/\/+$/, '') + '/' + img.replace(/^\/+/, '') : img
// }

// console.log({
//   AWS_MEDIA_URL: JSON.stringify(process.env.AWS_MEDIA_URL),
//   IMAGE_PATH: JSON.stringify(process.env.IMAGE_PATH)
// })

// module.exports = {
//   categoryTree: async (req, res) => {
//     try {
//       // Fetch only root categories (parentId = null)
//       let queryResult = await Category.find(
//         {
//           parentId: null,
//           status: 'active',
//           level: { $gte: 0, $lte: 2 }
//         },
//         {
//           _id: 1,
//           parentId: 1,
//           name: 1,
//           image: 1,
//           level: 1
//         }
//       )
//         .sort({ level: -1 })
//         .lean()

//       if (!queryResult || queryResult.length === 0) {
//         return res.json(responseData('CATEGORY_LIST_EMPTY', [], req, true))
//       }

//       // Add absolute image path
//       const flatData = queryResult.map((cat) => ({
//         ...cat,
//         // image:
//         //   !cat.image || cat.image === ''
//         //     ? ''
//         //     : process.env.IMAGE_PATH + cat.image
//         image: toImage(cat.image)
//       }))

//       return res.json(responseData('CATEGORY_TREE', flatData, req, true))
//     } catch (error) {
//       console.log('error', error)
//       return res.json(responseData('ERROR_OCCUR', error.message, req, false))
//     }
//   }
// }


const { responseData } = require('../../helpers/responseData')
const Category = require('../../models/category.model')

module.exports = {
  categoryTree: async (req, res) => {
    try {
      const pipeline = [
        {
          $match: {
            parentId: null,
            status: 'active',
            level: { $gte: 0, $lte: 2 }
          }
        },
        {
          $project: {
            _id: 1,
            parentId: 1,
            name: 1,
            level: 1,
            image: 1
          }
        },
        { $sort: { level: -1 } },
        {
          $addFields: {
            image: {
              $cond: [
                {
                  $or: [
                    { $eq: ['$image', null] },
                    { $eq: ['$image', ''] }
                  ]
                },
                '', // empty

                {
                  $cond: [
                    {
                      $regexMatch: {
                        input: '$image',
                        regex: /^https?:\/\//
                      }
                    },
                    '$image', // already absolute (cloudinary)

                    {
                      // legacy relative image (local uploads)
                      $cond: [
                        {
                          $or: [
                            { $eq: [process.env.AWS_MEDIA_URL, null] },
                            { $eq: [process.env.AWS_MEDIA_URL, ''] },
                            { $eq: [process.env.AWS_MEDIA_URL, 'undefined'] },
                            { $eq: [process.env.AWS_MEDIA_URL, 'null'] }
                          ]
                        },
                        {
                          // no prefix case fallback
                          $cond: [
                            {
                              $or: [
                                { $eq: [process.env.IMAGE_PATH, null] },
                                { $eq: [process.env.IMAGE_PATH, ''] },
                                { $eq: [process.env.IMAGE_PATH, 'undefined'] },
                                { $eq: [process.env.IMAGE_PATH, 'null'] }
                              ]
                            },
                            '$image', // final fallback relative

                            { $concat: [process.env.IMAGE_PATH, '$image'] }
                          ]
                        },

                        { $concat: [process.env.AWS_MEDIA_URL, '$image'] }
                      ]
                    }
                  ]
                }
              ]
            }
          }
        }
      ]

      const result = await Category.aggregate(pipeline)

      return res.json(responseData('CATEGORY_TREE', result, req, true))
    } catch (err) {
      console.log('CATEGORY_PIPELINE_ERROR', err)
      return res.json(responseData('ERROR_OCCUR', err.message, req, false))
    }
  }
}
