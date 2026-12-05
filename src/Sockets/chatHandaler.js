import Message from '../models/message.model.js';
import {isChannelMember } from '../Services/Channel.service.js';
export const registerChatHandlers = (io, socket) => {
  // join a channel room, only if the user belongs to that workspace
  socket.on('joinChannel', async (channelId) => {
    try {
      const allowed = await isChannelMember(socket.user._id, channelId);
      if (!allowed) {
        return socket.emit('errorMessage', { message: 'Not allowed to join this channel' });
      }
      socket.join(String(channelId));
      socket.emit('joinedChannel', { channelId });
    } catch (error) {
      socket.emit('errorMessage', { message: 'Failed to join channel' });
    }
  });
  // User leaves a channel
  socket.on('leaveChannel', (channelId) => {
    socket.leave(String(channelId));
  });

  // User sends a message
socket.on('sendMessage', async ({ channelId, content } = {}) => {
    try {
      if (!content || !content.trim()) {
        return socket.emit('errorMessage', { message: 'Message cannot be empty' });
      }

      const allowed = await isChannelMember(socket.user._id, channelId);
      if (!allowed) {
        return socket.emit('errorMessage', { message: 'Not allowed to send in this channel' });
      }

      const message = await Message.create({
        channel: channelId,
        sender: socket.user._id,
        content: content.trim(),
      });

      const populatedMessage = await message.populate('sender', 'userName avatar');

      io.to(String(channelId)).emit('newMessage', populatedMessage);
    } catch (error) {
      socket.emit('errorMessage', { message: 'Failed to send message' });
    }
  });

 socket.on('disconnect', () => {
    console.log(`${socket.user.userName || socket.user.name} disconnected`);
  });
};