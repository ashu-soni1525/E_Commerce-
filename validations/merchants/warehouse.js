const { check, param } = require('express-validator')

module.exports.validate = (method) => {
  switch (method) {
    case 'createWarehouse': {
      return [
        check('name')
          .notEmpty()
          .withMessage('WAREHOUSE_NAME_REQUIRED')
          .isString()
          .withMessage('WAREHOUSE_NAME_INVALID'),

        check('address').notEmpty().withMessage('WAREHOUSE_ADDRESS_REQUIRED'),

        check('city').notEmpty().withMessage('CITY_REQUIRED'),

        check('state').notEmpty().withMessage('STATE_REQUIRED'),

        check('country').notEmpty().withMessage('COUNTRY_REQUIRED'),

        check('pincode')
          .notEmpty()
          .withMessage('PINCODE_REQUIRED')
          .isNumeric()
          .withMessage('PINCODE_INVALID'),

        check('managerName')
          .optional()
          .isString()
          .withMessage('MANAGER_NAME_INVALID'),

        check('managerPhone')
          .optional()
          .isMobilePhone()
          .withMessage('MANAGER_PHONE_INVALID'),

        check('isDefault')
          .optional()
          .isBoolean()
          .withMessage('DEFAULT_FLAG_INVALID'),

        // NEW (Geo-validation)
        check('latitude')
          .optional()
          .isFloat({ min: -90, max: 90 })
          .withMessage('INVALID_LATITUDE'),

        check('longitude')
          .optional()
          .isFloat({ min: -180, max: 180 })
          .withMessage('INVALID_LONGITUDE')
      ]
    }

    case 'warehouseList': {
      return [
        check('keyword').optional().isString().withMessage('INVALID_KEYWORD'),
        check('status')
          .optional()
          .isIn(['active', 'inactive'])
          .withMessage('INVALID_STATUS'),
        check('startDate')
          .optional()
          .isISO8601()
          .withMessage('INVALID_START_DATE'),
        check('endDate').optional().isISO8601().withMessage('INVALID_END_DATE'),

        // pagination
        check('page').optional().isNumeric().withMessage('INVALID_PAGE'),
        check('pageSize')
          .optional()
          .isNumeric()
          .withMessage('INVALID_PAGE_SIZE')
      ]
    }

    case 'editWarehouse': {
      return [
        check('name')
          .optional()
          .isString()
          .withMessage('WAREHOUSE_NAME_INVALID'),
        check('address')
          .optional()
          .isString()
          .withMessage('WAREHOUSE_ADDRESS_INVALID'),
        check('city').optional().isString().withMessage('CITY_INVALID'),
        check('state').optional().isString().withMessage('STATE_INVALID'),
        check('country').optional().isString().withMessage('COUNTRY_INVALID'),
        check('pincode').optional().isNumeric().withMessage('PINCODE_INVALID'),
        check('managerName')
          .optional()
          .isString()
          .withMessage('MANAGER_NAME_INVALID'),
        check('managerPhone')
          .optional()
          .isMobilePhone()
          .withMessage('MANAGER_PHONE_INVALID'),
        check('isDefault')
          .optional()
          .isBoolean()
          .withMessage('DEFAULT_FLAG_INVALID'),

        // NEW GEO VALIDATION
        check('latitude')
          .optional()
          .isFloat({ min: -90, max: 90 })
          .withMessage('INVALID_LATITUDE'),
        check('longitude')
          .optional()
          .isFloat({ min: -180, max: 180 })
          .withMessage('INVALID_LONGITUDE')
      ]
    }

    case 'deleteWarehouse': {
      return [
        param('id')
          .notEmpty()
          .withMessage('WAREHOUSE_ID_REQUIRED')
          .isMongoId()
          .withMessage('INVALID_WAREHOUSE_ID')
      ]
    }

    case 'restoreWarehouse': {
      return [
        param('id')
          .notEmpty()
          .withMessage('WAREHOUSE_ID_REQUIRED')
          .isMongoId()
          .withMessage('INVALID_WAREHOUSE_ID')
      ]
    }

    case 'updateWarehouseStock': {
      return [
        check('variantId')
          .notEmpty()
          .withMessage('VARIANT_ID_REQUIRED')
          .isMongoId()
          .withMessage('INVALID_VARIANT_ID'),

        check('warehouseId')
          .notEmpty()
          .withMessage('WAREHOUSE_ID_REQUIRED')
          .isMongoId()
          .withMessage('INVALID_WAREHOUSE_ID'),

        check('operation')
          .notEmpty()
          .withMessage('OPERATION_REQUIRED')
          .isIn(['set', 'increase', 'decrease'])
          .withMessage('INVALID_OPERATION'),

        check('quantity')
          .notEmpty()
          .withMessage('QUANTITY_REQUIRED')
          .isNumeric()
          .withMessage('INVALID_QUANTITY')
          .custom((v) => v >= 0)
          .withMessage('QUANTITY_MUST_BE_POSITIVE')
      ]
    }

    case 'warehouseStockList': {
      return [
        check('warehouseId')
          .optional()
          .isMongoId()
          .withMessage('INVALID_WAREHOUSE_ID'),
        check('variantId')
          .optional()
          .isMongoId()
          .withMessage('INVALID_VARIANT_ID'),
        check('startDate')
          .optional()
          .isISO8601()
          .withMessage('INVALID_START_DATE'),
        check('endDate').optional().isISO8601().withMessage('INVALID_END_DATE'),
        check('page').optional().isNumeric().withMessage('INVALID_PAGE'),
        check('pageSize')
          .optional()
          .isNumeric()
          .withMessage('INVALID_PAGE_SIZE')
      ]
    }

    case 'warehouseDetails': {
      return [
        param('id')
          .notEmpty()
          .withMessage('WAREHOUSE_ID_REQUIRED')
          .isMongoId()
          .withMessage('INVALID_WAREHOUSE_ID')
      ]
    }

    case 'changeWarehouseStatus': {
      return [
        param('id')
          .notEmpty()
          .withMessage('WAREHOUSE_ID_REQUIRED')
          .isMongoId()
          .withMessage('INVALID_WAREHOUSE_ID'),

        check('status')
          .notEmpty()
          .withMessage('STATUS_REQUIRED')
          .isIn(['active', 'inactive'])
          .withMessage('INVALID_STATUS')
      ]
    }

    default:
      return []
  }
}
