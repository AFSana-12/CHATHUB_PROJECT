import 'dotenv/config';
import express from "express";
import { createServer } from 'http';
import { Server } from 'socket.io';
import connectDB from "./Config/db.js";
import app from "./app.js";
import { initializeSocket } from './src/Sockets/socketManager.js';
const httpServer=createServer(app);//so here we can wrap the express ap in http server and then we can use this http server to create a socket io server 
const io=new Server(httpServer,{
    cors:{
     origin: process.env.CLIENT_URL,
    credentials: true
    }
})
initializeSocket(io);
connectDB()
const PORT=process.env.PORT ||3000
httpServer.listen(PORT, () => {
    console.log(`server is running on port ${PORT}`)
})
export {io}