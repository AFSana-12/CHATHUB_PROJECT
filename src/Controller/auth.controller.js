import User from "../models/User.model.js";
import jwt from "jsonwebtoken";
// import bcrypt from "bcryptjs" 
import dotenv from "dotenv";
dotenv.config()

export const generateToken=(user)=>{
    return jwt.sign({id:user._id},process.env.JWT_SECRET,{
        expiresIn:process.env.JWT_EXPIRE
    })
}

const sendTokenResponse=(user,status,res)=>{
    const token=generateToken(user)
    const cookieOPtions={
        httpOnly: true,//cookie can not accessed by the  client side  script
        secure: process.env.NODE_ENV === "production",//cookie will send only over https in producion
        sameSite:'strict',//cookie will only be send same site 
        maxAge:7 * 24 * 60 * 60 * 1000 //7 days valid 
    }
    res.status(status)
    .cookie('token', token, cookieOPtions)
    .json({
      success: true,
      user: {
        id: user._id,
        userName: user.userName,
        email: user.email
      }
    });
};
    
    
export const registerUser=async(req,res)=>{
 const {userName,email,password}=req.body;
 if(!userName || !email || !password){
     return res.status(400).json({success:false,message:"Please provide all required fields"})
 }
 const existUser=await User.findOne({email})
 if(existUser){
     return res.status(400).json({success:false,message:"User already exists"})
 }
 const user=await User.create({
     userName,
     email,
     password
 })
 sendTokenResponse(user,201,res)
}

export const loginUser=async(req,res)=>{
    const {email,password}=req.body;
    if(!email || !password){
        return res.status(400).json({success:false,message:"Please provide email and password"})
    }
    const user=await User.findOne({email}).select("+password");
    if(!user){
        return res.status(401).json({success:false,message:"Invalid credentials"})
    }
    const isMatch=await user.comparePassword(password);
    if(!isMatch){
        return res.status(401).json({success:false,message:"Invalid credentials"})
    }
    sendTokenResponse(user,200,res)
}

export const LogOutUser=async(req,res)=>{
    res.cookie('token','none',{
         expires: new Date(Date.now() + 10 * 1000),
    httpOnly: true

    })
    res.status(200).json({ success: true, message: 'Logged out' });
}
