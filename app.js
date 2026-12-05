import express from 'express';
import cookieParser from "cookie-parser";
import AuthRoutes from "./src/Routes/auth.routes.js"
import workspaceRoutes from "./src/Routes/workSpace.routes.js";
import channelRoutes from "./src/Routes/channel.routes.js"
import messageRoutes from "./src/Routes/message.routes.js"
import cors from "cors"
import passport from "./Config/passport.js"
const app=express()
app.use(express.json())
app.use(express.urlencoded({
    extended:true
}))
app.use(cookieParser())
app.use(cors({
    origin:process.env.CLIENT_URL,
    credentials:true
}))
app.use(passport.initialize());
app.use('/api/v1/auth', AuthRoutes)
app.use('/api/v1/workspaces', workspaceRoutes)
app.use('/api/v1/workspaces/:workspaceId/channels', channelRoutes)  
app.use('/api/v1/channels/:channelId/messages', messageRoutes)
app.get('/',(req,res)=>{
    res.send("hello world ")
})


export default app