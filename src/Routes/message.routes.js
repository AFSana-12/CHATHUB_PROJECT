import express from "express";
import {checkChannelMember} from '../Middlewares/channelAccess.Middleware.js'
import {sendMessage,getMessages} from "../Controller/message.controller.js"
import {protect} from "../Middlewares/auth.Middleware.js"
const router=express.Router({mergeParams:true})
router.post("/",protect,checkChannelMember,sendMessage)
router.get("/",protect,checkChannelMember,getMessages)
export default router;