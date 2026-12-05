import mongoose from 'mongoose';
import Channel from '../models/channel.model.js';
import Workspace from '../models/workspace.model.js';

// true only if the user is a member of the workspace that owns this channel
export const isChannelMember = async (userId, channelId) => {
  if (!mongoose.isObjectIdOrHexString(channelId)) return false;

  const channel = await Channel.findById(channelId).select('workspace');
  if (!channel) return false;

  const workspace = await Workspace.findOne({
    _id: channel.workspace,
    'members.user': userId,
  }).select('_id');

  return Boolean(workspace);
};