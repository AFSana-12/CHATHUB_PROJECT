import express from "express";
import {createWorkspace,addMember,getMyWorkspaces } from "../Controller/workSpace.controller.js";
import {protect} from "../Middlewares/auth.Middleware.js";
import {checkWorkspaceRole } from "../Middlewares/rbac.middleware.js";

const router = express.Router();
router.post("/",protect,createWorkspace);
router.get("/",protect,getMyWorkspaces);
router.post('/:workspaceId/members', protect, checkWorkspaceRole(['owner', 'admin']), addMember); 
export default router;