const { responseData } = require("../../helpers/responseData");
const wishlistService = require("../../services/users/wishlist.services");

module.exports = {
  list: async (req, res) => {
    try {
      const response = await wishlistService.list(req);
      return res.json(responseData(response.key, response.data, req, response.success));
    } catch (error) {
      return res.json(responseData("SOMETHING_WENT_WRONG", {}, req, false));
    }
  },

  add: async (req, res) => {
    // console.log('fsdgfhdbsfgdfng_________')
    try {
      const response = await wishlistService.add(req);
      return res.json(responseData(response.key, response.data, req, response.success));
    } catch (err) {
      return res.json(responseData("SOMETHING_WENT_WRONG", {}, req, false));
    }
  },

  remove: async (req, res) => {
    try {
      const response = await wishlistService.remove(req);
      return res.json(responseData(response.key, response.data, req, response.success));
    } catch (err) {
      return res.json(responseData("SOMETHING_WENT_WRONG", {}, req, false));
    }
  }
};
