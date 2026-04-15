// controllers/merchant/merchant.controller.js

const { responseData } = require("../../helpers/responseData");
const merchantService = require("../../services/merchant/merchant.services");

module.exports = {
  merchantRegister: async (req, res) => {
    try {
      await merchantService.merchantRegister(req, res);
    } catch (err) {
      console.log("Error merchantRegister =>", err.message);
      return res
        .status(422)
        .json(responseData(err.message || "SOMETHING_WENT_WRONG", {}, req));
    }
  },

  merchantLogin: async (req, res) => {
    try {
      await merchantService.merchantLogin(req, res);
    } catch (err) {
      console.log("Error merchantLogin =>", err.message);
      return res
        .status(422)
        .json(responseData(err.message || "SOMETHING_WENT_WRONG", {}, req));
    }
  },

  merchantProfile: async (req, res) => {
    try {
      await merchantService.merchantProfile(req, res);
    } catch (err) {
      console.log("Error merchantProfile =>", err.message);
      return res
        .status(422)
        .json(responseData(err.message || "SOMETHING_WENT_WRONG", {}, req));
    }
  },

  editMerchant: async (req, res) => {
    try {
      await merchantService.editMerchantProfile(req, res);
    } catch (err) {
      console.log("Error editMerchant =>", err.message);
      return res
        .status(422)
        .json(responseData(err.message || "SOMETHING_WENT_WRONG", {}, req));
    }
  },

  changePassword: async (req, res) => {
    try {
      await merchantService.changePassword(req, res);
    } catch (err) {
      console.log("Error changePassword =>", err.message);
      return res
        .status(422)
        .json(responseData(err.message || "SOMETHING_WENT_WRONG", {}, req));
    }
  },

  merchantForgotPassword: async (req, res) => {
    try {
      await merchantService.merchantForgotPassword(req, res);
    } catch (err) {
      console.log("Error merchantForgotPassword =>", err.message);
      return res
        .status(422)
        .json(responseData(err.message || "SOMETHING_WENT_WRONG", {}, req));
    }
  },

  merchantResetPassword: async (req, res) => {
    try {
      await merchantService.merchantResetPassword(req, res);
    } catch (err) {
      console.log("Error merchantResetPassword =>", err.message);
      return res
        .status(422)
        .json(responseData(err.message || "SOMETHING_WENT_WRONG", {}, req));
    }
  },

  // updateBankDetails: async (req, res) => {
  //   try {
  //     await merchantService.updateBankDetails(req, res);
  //   } catch (err) {
  //     console.log("Error updateBankDetails =>", err.message);
  //     return res
  //       .status(422)
  //       .json(responseData(err.message || "SOMETHING_WENT_WRONG", {}, req));
  //   }
  // },

  // uploadKycDocuments: async (req, res) => {
  //   try {
  //     await merchantService.uploadKycDocuments(req, res);
  //   } catch (err) {
  //     console.log("Error uploadKycDocuments =>", err.message);
  //     return res
  //       .status(422)
  //       .json(responseData(err.message || "SOMETHING_WENT_WRONG", {}, req));
  //   }
  // },

  deleteMerchantAccount: async (req, res) => {
    try {
      await merchantService.softDeleteMerchant(req, res);
    } catch (err) {
      console.log("Error deleteMerchantAccount =>", err.message);
      return res
        .status(422)
        .json(responseData(err.message || "SOMETHING_WENT_WRONG", {}, req));
    }
  },

  // restoreMerchantAccount: async (req, res) => {
  //   try {
  //     await merchantService.restoreMerchantAccount(req, res);
  //   } catch (err) {
  //     console.log("Error restoreMerchantAccount =>", err.message);
  //     return res
  //       .status(422)
  //       .json(responseData(err.message || "SOMETHING_WENT_WRONG", {}, req));
  //   }
  // },

  // changeStatus: async (req, res) => {
  //   try {
  //     await merchantService.changeStatus(req, res);
  //   } catch (err) {
  //     console.log("Error changeStatus =>", err.message);
  //     return res
  //       .status(422)
  //       .json(responseData(err.message || "SOMETHING_WENT_WRONG", {}, req));
  //   }
  // }
};
