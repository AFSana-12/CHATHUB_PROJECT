import express from "express";
import {createChannel,getChannels} from "../Controller/channel.controller.js"
import {checkChannelMember} from '../Middlewares/channelAccess.Middleware.js'
import {protect} from "../Middlewares/auth.Middleware.js"
import {checkWorkspaceRole}from "../Middlewares/rbac.middleware.js"
const router=express.Router({mergeParams:true})
router.post("/",protect,checkWorkspaceRole(['owner', 'admin']),createChannel)
router.get("/",protect,checkWorkspaceRole(['owner', 'admin','member']),getChannels)
export default router;