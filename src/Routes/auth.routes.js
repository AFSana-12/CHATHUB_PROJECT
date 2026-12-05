import express from "express";

import {registerUser,generateToken,loginUser,LogOutUser} from "../Controller/auth.controller.js"
import {protect} from "../Middlewares/auth.Middleware.js"
import passport from "../../Config/passport.js"

const router = express.Router();
router.post("/register", registerUser);
router.post("/login", loginUser);
router.get("/logout", LogOutUser);
router.get("/profile", protect, (req, res) => {
    res.status(200).json({
        success:true,
        user:req.user
    })})
router.get("/google",passport.authenticate("google",{
    scope:["profile","email"],
    session:false
}))

router.get("/google/callback",
    passport.authenticate("google",{
        session:false,
        failureRedirect: '/login' 

    }),
    (req,res)=>{
        const token =generateToken(req.user._id);
     res.cookie('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000
    }); 
    res.redirect(process.env.CLIENT_URL);  
    }
)
export default router;