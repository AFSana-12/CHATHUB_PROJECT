import jwt from 'jsonwebtoken';
import User from '../models/User.model.js';
const parseCookies = (cookieHeader) => {
    if (!cookieHeader) return {};
    return Object.fromEntries(
        cookieHeader.split(';').map(cookie => {
            const [key, ...val] = cookie.trim().split('=');
            return [key, val.join('=')];
        })
    );
};
export const socketAuthMiddleware=async(socket,next)=>{
    try{
        const cookieHeader=socket.handshake.headers.cookie;
        if(!cookieHeader){
            return next(new Error('Authentication error: No cookie found'));
        }
        const cookies=parseCookies(cookieHeader);
        const token=cookies.token;
        console.log('token',token)
        if(!token){
            throw new Error('No token provided');
        }
        const decoded=jwt.verify(token,process.env.JWT_SECRET);
        const user=await User.findById(decoded.id).select('-password');
        console.log('user',user)
        if(!user){
            throw new Error('User not found');
        }
        socket.user=user;
        console.log('socket.user',socket.user)
        next();
    }catch(error){
        console.error('socket error',error)
        next(new Error('Authentication error'));
    }
}