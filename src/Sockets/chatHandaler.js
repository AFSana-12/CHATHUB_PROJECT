import Message from '../models/message.model.js';
import {isChannelMember } from '../Services/Channel.service.js';
import {filterOnlineUsers} from '../Sockets/presence.services.js'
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
// Presence snapshot for a workspace (members only)
  socket.on('presence:get', async ({ workspaceId } = {}, callback) => {
    try {
      if (typeof callback !== 'function') return;

      if (
        !workspaceId ||
        typeof workspaceId !== 'string' ||
        !mongoose.isValidObjectId(workspaceId)
      ) {
        return callback({ error: 'Invalid workspaceId' });
      }

      // Membership + data in one query: non-members get "not found"
      const workspace = await workspaceModel
        .findOne({ _id: workspaceId, 'members.user': socket.user._id })
        .select('members.user')
        .lean();

      if (!workspace) {
        return callback({ error: 'Workspace not found' });
      }

      const memberIds = workspace.members.map((m) => String(m.user));
      const onlineUserIds = await filterOnlineUsers(memberIds);

      callback({ onlineUserIds });
    } catch (error) {
      // Redis/MongoDB problem → snapshot is unknown, never a false list
      socket.emit('errorMessage', { message: 'Presence temporarily unavailable' });
      if (typeof callback === 'function') {
        callback({ error: 'Presence temporarily unavailable' });
      }
    }
  });
 socket.on('disconnect', () => {
    console.log(`${socket.user.userName || socket.user.name} disconnected`);
  });
};