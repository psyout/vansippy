import express from "express";

import {
   addLocation,
   deleteLocation,
   getLocationById,
   getLocations,
   getAdminLocations,
   setLocationVisibility,
   updateLocation,
} from "../controllers/location.controller.js";
import { requireAdmin, requireAuth } from "../middleware/requireAuth.js";
import {
   createImageUploadSignature,
   deleteLocationImage,
   reorderLocationImages,
   saveUploadedImage,
   updateLocationImage,
} from "../controllers/locationImage.controller.js";
import {
   getGooglePlacePhotos,
   searchGooglePlaces,
   verifyGooglePlace,
} from "../controllers/locationGooglePlace.controller.js";

const router = express.Router();

// Router to get all locations
router.get("/", getLocations);
router.get("/admin", requireAuth, requireAdmin, getAdminLocations);
router.patch("/:id/visibility", requireAuth, requireAdmin, setLocationVisibility);

// Router to get a single location
router.get("/:id", getLocationById);

// Router to Add Location
router.post("/", requireAuth, requireAdmin, addLocation);

router.post("/:id/images/signature", requireAuth, requireAdmin, createImageUploadSignature);
router.post("/:id/images", requireAuth, requireAdmin, saveUploadedImage);
router.patch("/:id/images/order", requireAuth, requireAdmin, reorderLocationImages);
router.patch("/:id/images/:imageId", requireAuth, requireAdmin, updateLocationImage);
router.delete("/:id/images/:imageId", requireAuth, requireAdmin, deleteLocationImage);
router.post("/:id/google-place/search", requireAuth, requireAdmin, searchGooglePlaces);
router.put("/:id/google-place", requireAuth, requireAdmin, verifyGooglePlace);
router.get("/:id/google-place/photos", requireAuth, requireAdmin, getGooglePlacePhotos);

// Router to Update Location
router.put("/:id", requireAuth, requireAdmin, updateLocation);

// Router to Delete Location
router.delete("/:id", requireAuth, requireAdmin, deleteLocation);

export default router;
