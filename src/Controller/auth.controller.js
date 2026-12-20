import User from "../models/User.model.js";
import jwt from "jsonwebtoken";
import { normalizeEmail } from '../Services/emailNormalization.service.js';
// import bcrypt from "bcryptjs" 
import {queueWelcomeEmail} from "../queues/email.queue.js"
import {generateAndSaveOTP,verifyOTP} from '../Services/otp.service.js';
import {queuePasswordResetEmail} from '../queues/email.queue.js';
import crypto from 'crypto'; 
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
 const userName = typeof req.body?.userName === 'string' ? req.body.userName.trim() : '';
const email = normalizeEmail(req.body?.email);
const { password } = req.body ?? {};
if (!userName || !email || typeof password !== 'string') {
    return res.status(400).json({success:false,message:"Please provide all required fields"})
}
 const existUser=await User.findOne({email})
 if(existUser){
     return res.status(400).json({success:false,message:"User already exists"})
 }
 let user;
try {
  user = await User.create({
    userName,
    email,
    password
  });
} catch (error) {
  if (error && error.code === 11000) {
    return res.status(409).json({success:false,message:"User already exists"});
  }
  throw error;
}
 
   await queueWelcomeEmail({
    userId: user._id,
    email: user.email,
    userName: user.userName
  });
 sendTokenResponse(user,201,res)
}

export const loginUser=async(req,res)=>{
    const email = normalizeEmail(req.body?.email);
const { password } = req.body ?? {};
if (!email || typeof password !== 'string') {
    return res.status(400).json({ success: false, message: 'Please provide email and password' });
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


export const forgotPassword = async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);

if (!email) {
  return res.status(400).json({ success: false, message: 'A valid email is required' });
}

    const user = await User.findOne({ email });

    // SECURITY RULE: Always return a generic message, 
    // so attackers cannot guess which emails exist.
    const genericResponse = { 
      success: true, 
      message: 'If an account exists, reset instructions may be sent.' 
    };

    if (!user) {
      return res.status(200).json(genericResponse);
    }

    // 2. Generate the OTP and save hash to Redis
  const { otp } = await generateAndSaveOTP(email);

    // 3. Queue the email
    const queueResult = await queuePasswordResetEmail({
      userId: user._id,
      email: user.email,
      userName: user.userName,
      otp: otp
    });
    if (queueResult === false) {
  console.error('Password reset email was not confirmed as queued.');
}

    // 4. Respond
    res.status(200).json(genericResponse);

  } catch (error) {
    console.error('Forgot password error:', error.message);
    res.status(500).json({ success: false, message: 'Something went wrong. Please try again later.' });
  }
};

export const resetPassword = async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
const { otp, newPassword } = req.body ?? {};

    // 1. Validate inputs
   if (!email || typeof otp !== 'string' || typeof newPassword !== 'string') {
  return res.status(400).json({
    success: false,
    message: 'A valid email, OTP, and new password are required',
  });
}

if (!/^\d{6}$/.test(otp)) {
  return res.status(400).json({ success: false, message: 'Invalid OTP format' });
}

if (newPassword.length < 6) {
  return res.status(400).json({
    success: false,
    message: 'Password must be at least 6 characters',
  });
}

    // 2. Verify OTP via Redis
    const otpCheck = await verifyOTP(email, otp);

    if (!otpCheck.valid) {
      let msg = 'Invalid or expired code.';
      if (otpCheck.reason === 'too_many_attempts') {
        msg = 'Too many failed attempts. Please request a new code.';
      }
      return res.status(400).json({ success: false, message: msg });
    }

    // 3. Find the user
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ success: false, message: 'Invalid or expired code.' });
    }

    // 4. Update password (your pre('save') hook will hash it!)
    user.password = newPassword;
    await user.save();

    res.status(200).json({ success: true, message: 'Password has been reset successfully. You can now log in.' });

  } catch (error) {
    console.error('Reset password error:', error.message);
    res.status(500).json({ success: false, message: 'Something went wrong. Please try again later.' });
  }
};
