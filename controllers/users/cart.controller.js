const { responseData } = require("../../helpers/responseData");
const cartService = require("../../services/users/cart.services");

module.exports = {
  list: async (req, res) => {
    try {
      const result = await cartService.list(req);

      return res.json(
        responseData(result.key, result.data, req, result.success)
      );

    } catch (error) {
      const msg = error.message || "SOMETHING_WENT_WRONG";
      return res.status(500).json(responseData(msg, {}, req, false));
    }
  },

  add: async (req, res) => {
    try {
      const result = await cartService.add(req);

      return res.json(
        responseData(result.key, result.data, req, result.success)
      );

    } catch (error) {
      const msg = error.message || "SOMETHING_WENT_WRONG";
      return res.status(500).json(responseData(msg, {}, req, false));
    }
  },

  update: async (req, res) => {
    try {
      const result = await cartService.update(req);

      return res.json(
        responseData(result.key, result.data, req, result.success)
      );

    } catch (error) {
      const msg = error.message || "SOMETHING_WENT_WRONG";
      return res.status(500).json(responseData(msg, {}, req, false));
    }
  },

  remove: async (req, res) => {
    try {
      const result = await cartService.remove(req);

      return res.json(
        responseData(result.key, result.data, req, result.success)
      );

    } catch (error) {
      const msg = error.message || "SOMETHING_WENT_WRONG";
      return res.status(500).json(responseData(msg, {}, req, false));
    }
  },
  clearCart: async (req, res) => {
  try {
    const result = await cartService.clearCart(req);

    return res.json(
      responseData(result.key, result.data, req, result.success)
    );

  } catch (err) {
    return res.status(500).json(
      responseData("SERVER_ERROR", { error: err.message }, req, false)
    );
  }
},

};
