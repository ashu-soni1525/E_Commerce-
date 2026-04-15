// controllers/checkoutController.js
const checkoutService = require('../../services/users/inventory.services');
const { responseData } = require('../../helpers/responseData');

module.exports = {
  /* -----------------------------------------------------
     CHECKOUT
  ----------------------------------------------------- */
  // controllers/users/checkout.controller.js


checkout : async (req, res) => {
  try {
    await checkoutService.checkout(req, res);
  } catch (err) {
    return res.json(responseData("ERROR_OCCUR", {}, req, false));
  }
},


  /* -----------------------------------------------------
     RESERVE STOCK
  ----------------------------------------------------- */
  reserveStock: async (req, res) => {
    try {
      const result = await checkoutService.reserveStock(
        { req, user: req.user },
        req.body
      );

      return res.json(result);
    } catch (err) {
      console.error("checkoutController.reserveStock error =>", err);
      return res.json(responseData("ERROR_OCCUR", {}, req, false));
    }
  },

  /* -----------------------------------------------------
     RELEASE STOCK
  ----------------------------------------------------- */
  releaseStock: async (req, res) => {
    try {
      const result = await checkoutService.releaseStock(
        { req, user: req.user },
        req.body
      );

      return res.json(result);
    } catch (err) {
      console.error("checkoutController.releaseStock error =>", err);
      return res.json(responseData("ERROR_OCCUR", {}, req, false));
    }
  },

  /* -----------------------------------------------------
     CONFIRM STOCK (AFTER PAYMENT SUCCESS)
  ----------------------------------------------------- */
  confirmStock: async (req, res) => {
    try {
      const result = await checkoutService.confirmStock(
        { req, user: req.user },
        req.body
      );

      return res.json(result);
    } catch (err) {
      console.error("checkoutController.confirmStock error =>", err);
      return res.json(responseData("ERROR_OCCUR", {}, req, false));
    }
  },

  /* -----------------------------------------------------
     CHECK SHIPPING (BEST WAREHOUSE)
  ----------------------------------------------------- */
  check: async (req, res) => {
    try {
      const result = await checkoutService.checkShipping(req);

      return res.json(
        responseData(result.key, result.data || {}, req, result.success)
      );
    } catch (err) {
      console.error("checkoutController.checkShipping error =>", err);
      return res.json(responseData("ERROR_OCCUR", {}, req, false));
    }
  }
};
