const express = require('express');
const router = express.Router();

const { verifyToken } = require('../../middlewares/verifyToken');
const validationRule = require('../../validations/admins/banner');
const banner = require('../../controllers/admins/banner.controller');

const { uploadBanner } = require('../../middlewares/multerUpload');

router.post(
  '/',
  verifyToken,
  uploadBanner.single('image'),   
  validationRule.validate('add-banner'),
  banner.addBanner
);

router.get('/list', verifyToken, banner.listBanner);

router.put(
  '/update/:id',
  verifyToken,
  uploadBanner.single('image'),  
  validationRule.validate('add-banner'),
  banner.updateBanner
);

router.delete(
  '/delete/:id',
  verifyToken,
  banner.deleteBanner
);

router.put(
  '/status-change/:id',
  verifyToken,
  validationRule.validate('status-banner'),
  banner.statusChange
);

router.put(
  '/re-order',
  verifyToken,
  banner.reOrderBanner
);

module.exports = router;
