const { body ,param} = require("express-validator");
const { validatorMiddleware } = require("../../helpers/helper");

module.exports.validate = (method) => {
  switch (method) {
    case "addToCart": {
      return [
        body("productId")
          .notEmpty()
          .withMessage("PRODUCT_ID_REQUIRED"),

        body("variantId")
          .optional(),

        body("quantity")
          .optional()
          .isInt({ min: 1 })
          .withMessage("INVALID_QUANTITY"),

        validatorMiddleware
      ];
    }

    case "updateCart": {
  return [
    param("cartItemId")
      .notEmpty()
      .withMessage("CART_ITEM_ID_REQUIRED"),

    body("quantity")
      .notEmpty()
      .withMessage("QUANTITY_REQUIRED")
      .isInt({ min: 0 })
      .withMessage("INVALID_QUANTITY"),

    validatorMiddleware
  ];
}


  case "removeCart": {
  return [
    param("cartItemId")
      .notEmpty()
      .withMessage("CART_ITEM_ID_REQUIRED"),

    validatorMiddleware
  ];
}


    case "addWishlist": {
      return [
        body("productId")
          .notEmpty()
          .withMessage("PRODUCT_ID_REQUIRED"),

        body("variantId")
          .optional(),

        validatorMiddleware
      ];
    }

    case "removeWishlist": {
      return [
        body("productId")
          .notEmpty()
          .withMessage("PRODUCT_ID_REQUIRED"),

        body("variantId")
          .optional(),

        validatorMiddleware
      ];
    }

    default:
      return [];
  }
};
