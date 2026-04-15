// const multer = require("multer")
// const constant = require("../helpers/constant")
// const path = require('path');
// const fs = require('fs');

// // const uploadPath = path.join(__dirname, '..', 'uploads');
//  const uploadPath = path.join(__dirname, '..', 'public', 'uploads');

// const ensureFolderExists = (folderPath) => {
//     if (!fs.existsSync(folderPath)) {
//         fs.mkdirSync(folderPath, { recursive: true });
//         console.log(`✅ '${folderPath}' folder created`);
//     }
// };

// ensureFolderExists(uploadPath);

// // Common storage configuration
// const storage = multer.diskStorage({
//   destination: function (req, file, cb) {
//     cb(null, uploadPath);
//   },
//   filename: function (req, file, cb) {
//     const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
//     cb(
//       null,
//       file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname)
//     );
//   }
// });

// // Image filter
// const imageFilter = (req, file, cb) => {
//   if (!file.originalname.match(/\.(jpg|jpeg|png|gif|webp|pdf)$/i)) {
//     return cb(new Error('Only image files are allowed!'), false);
//   }
//   if (!file.mimetype.startsWith('image/')) {
//     return cb(new Error('Only image files are allowed!'), false);
//   }
//   cb(null, true);
// };

// const allowAllFiles = (req, file, cb) => {
//   cb(null, true); // accepts everything
// };

// const productFileFilter = (req, file, cb) => {
//   const imageTypes = /\.(jpg|jpeg|png|gif|webp)$/i;
//   const videoTypes = /\.(mp4|mov|avi|mkv|wmv|flv)$/i;

//   // Check extension
//   if (imageTypes.test(file.originalname)) {
//     return cb(null, true); // image accepted
//   }

//   if (videoTypes.test(file.originalname)) {
//     return cb(null, true); // video accepted
//   }

//   return cb(new Error("Only images and videos are allowed!"), false);
// };

// const reviewFileFilter = (req, file, cb) => {
//   const imageTypes = /\.(jpg|jpeg|png|gif|webp)$/i;

//   // Check extension
//   if (imageTypes.test(file.originalname)) {
//     return cb(null, true); // image accepted
//   }

//   return cb(new Error("Only images are allowed!"), false);
// };

// const returnFileFilter = (req, file, cb) => {
//   const imageTypes = /\.(jpg|jpeg|png|gif|webp)$/i;

//   // Check extension
//   if (imageTypes.test(file.originalname)) {
//     return cb(null, true); // image accepted
//   }

//   return cb(new Error("Only images are allowed!"), false);
// };

// // CSV filter
// const csvFilter = (req, file, cb) => {
//   const allowedMimeTypes = ['text/csv', 'application/vnd.ms-excel', 'text/plain'];
//   const isCsvExtension = file.originalname.toLowerCase().endsWith('.csv');
//   const isCsvMimeType = allowedMimeTypes.includes(file.mimetype);
  
//   if (isCsvExtension || isCsvMimeType) {
//     cb(null, true);
//   } else {
//     cb(new Error('Only CSV files are allowed!'), false);
//   }
// };

// // Create specific upload instances
// const uploadProfile = multer({
//   storage,
//   fileFilter: imageFilter,
//   limits: { fileSize: constant.maxFileSizeLimit || 5 * 1024 * 1024 }
// });

// const uploadCSV = multer({ // Renamed to be more descriptive
//   storage: storage,
//   fileFilter: csvFilter,
//   limits: { fileSize: 5 * 1024 * 1024 }
// });

// // NEW: Create a specific upload instance for menu images
// const uploadMenu = multer({
//   storage,
//   fileFilter: imageFilter,
//   limits: { fileSize: constant.maxFileSizeLimit || 5 * 1024 * 1024 }
// });

// // const uploadProductImage = multer({ storage,
// //   fileFilter: imageFilter,
// //   limits: { fileSize: constant.maxFileSizeLimit || 5 * 1024 * 1024 }
// // });

// const uploadProductImage = multer({
//   storage,
//   fileFilter: productFileFilter,
//   limits: { fileSize: constant.maxFileSizeLimit || 20 * 1024 * 1024 } // increase if needed
// });

// const uploadReviewImage = multer({
//   storage,
//   fileFilter: reviewFileFilter,
//   limits: { fileSize: constant.maxFileSizeLimit || 20 * 1024 * 1024 }
// });

// const uploadReturnImage = multer({
//   storage,
//   fileFilter: returnFileFilter,
//   limits: { fileSize: constant.maxFileSizeLimit || 20 * 1024 * 1024 }
// });

// const upload = multer({
//   storage,
//   fileFilter: allowAllFiles,
//   limits: { fileSize: constant.maxFileSizeLimit }
// });

// const uploadBanner = multer({
//   storage,
//   fileFilter: imageFilter,
//   limits: { fileSize: constant.maxFileSizeLimit || 5 * 1024 * 1024 }
// });



// module.exports = {
//   uploadProfile,
//   uploadProductImage,
//   uploadReviewImage,
//   uploadReturnImage,
//   uploadCSV,
//   upload,
//   uploadMenu,
//   uploadBanner
// };

const multer = require("multer")
const { CloudinaryStorage } = require("multer-storage-cloudinary")
const cloudinary = require("../configs/cloudinary")
const constant = require("../helpers/constant")

/* ---------------- STORAGE ---------------- */

const baseStorage = new CloudinaryStorage({
  cloudinary,
  params: {
    resource_type: "auto", // image / video / pdf
    folder: "uploads",     // base folder in cloudinary
  }
})

/* ---------------- FILTERS ---------------- */

const imageFilter = (req, file, cb) => {
  if (!file.mimetype.startsWith("image/")) {
    return cb(new Error("Only image files are allowed!"), false)
  }
  cb(null, true)
}

const allowAllFiles = (req, file, cb) => cb(null, true)

const productFileFilter = (req, file, cb) => {
  const allowed = [
    "image/",
    "video/"
  ]
  if (allowed.some(type => file.mimetype.startsWith(type))) {
    return cb(null, true)
  }
  cb(new Error("Only images and videos allowed"), false)
}

const csvFilter = (req, file, cb) => {
  const allowed = [
    "text/csv",
    "application/vnd.ms-excel",
    "text/plain"
  ]
  if (allowed.includes(file.mimetype)) return cb(null, true)
  cb(new Error("Only CSV files allowed"), false)
}

/* ---------------- UPLOAD INSTANCES ---------------- */

const uploadProfile = multer({
  storage: new CloudinaryStorage({
    cloudinary,
    params: { folder: "profile" }
  }),
  fileFilter: imageFilter,
  limits: { fileSize: constant.maxFileSizeLimit || 5 * 1024 * 1024 }
})

const uploadMenu = multer({
  storage: new CloudinaryStorage({
    cloudinary,
    params: { folder: "menu" }
  }),
  fileFilter: imageFilter,
  limits: { fileSize: 5 * 1024 * 1024 }
})

const uploadProductImage = multer({
  storage: new CloudinaryStorage({
    cloudinary,
    params: { folder: "products", resource_type: "auto" }
  }),
  fileFilter: productFileFilter,
  limits: { fileSize: 20 * 1024 * 1024 }
})

const uploadReviewImage = multer({
  storage: new CloudinaryStorage({
    cloudinary,
    params: { folder: "reviews" }
  }),
  fileFilter: imageFilter,
  limits: { fileSize: 20 * 1024 * 1024 }
})

const uploadReturnImage = multer({
  storage: new CloudinaryStorage({
    cloudinary,
    params: { folder: "returns" }
  }),
  fileFilter: imageFilter,
  limits: { fileSize: 20 * 1024 * 1024 }
})

const uploadBanner = multer({
  storage: new CloudinaryStorage({
    cloudinary,
    params: { folder: "banners" }
  }),
  fileFilter: imageFilter,
  limits: { fileSize: 5 * 1024 * 1024 }
})

const uploadCSV = multer({
  storage: new CloudinaryStorage({
    cloudinary,
    params: { folder: "csv", resource_type: "raw" }
  }),
  fileFilter: csvFilter,
  limits: { fileSize: 5 * 1024 * 1024 }
})

const upload = multer({
  storage: baseStorage,
  fileFilter: allowAllFiles,
  limits: { fileSize: constant.maxFileSizeLimit }
})

module.exports = {
  uploadProfile,
  uploadProductImage,
  uploadReviewImage,
  uploadReturnImage,
  uploadCSV,
  upload,
  uploadMenu,
  uploadBanner
}
