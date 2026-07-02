import express from "express";
import {
  getEntities,
  getEntitiesByUnresolvedIssue,
  getEntityById,
} from "../controllers/entitiesController.js";

const router = express.Router();

router.get("/", getEntities);
router.get("/:id", getEntityById);
router.get("/grounded/unresolved", getEntitiesByUnresolvedIssue);

export default router;
