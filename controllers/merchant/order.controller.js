const merchantOrderService = require("../../services/merchant/order.service");
const responseData = require("../../helpers/responseData");
const mongoose = require("mongoose");

module.exports = {
  list: async (req, res) => {
    try {
      return await merchantOrderService.list(req, res);
    } catch (error) {
      console.log("merchant list error =>", error);
      return res.json(responseData("ERROR_OCCUR", error.message, req, false));
    }
  },
  details: async (req, res) => {
    try {
      return await merchantOrderService.details(req, res);
    } catch (error) {
      console.log("merchant order details error =>", error);
      return res.json(responseData("ERROR_OCCUR", error.message, req, false));
    }
  },


  updateStatus: async (req, res) => {
    try {
      return await merchantOrderService.updateStatus(req, res);
    } catch (error) {
      console.log("merchant update status error =>", error);
      return res.json(responseData("ERROR_OCCUR", error.message, req, false));
    }
  }
};
