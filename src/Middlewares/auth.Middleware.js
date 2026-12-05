import jwt from "jsonwebtoken";
import dotenv from "dotenv";
import User from "../models/User.model.js";

dotenv.config();
export const protect=async(req,res,next)=>{
    const token=req.cookies.token;
    if(!token){
        return res.status(401).json({success:false,message:"Not authorized to access this route"})
    }
    try {
        const decoded=jwt.verify(token,process.env.JWT_SECRET)
        req.user=await User.findById(decoded.id).select("-password")
        if(!req.user){
            return res.status(401).json({
                success: false,
                message: "User not found"
            })
        }
        next()
    } catch (error) {
        return res.status(401).json({success:false,message:"Not authorized to access this route"})
    }
}
