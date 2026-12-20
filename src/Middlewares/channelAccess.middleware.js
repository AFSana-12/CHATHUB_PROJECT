import Channel from '../models/channel.model.js'
import Workspace from '../models/workspace.model.js';
import mongoose from 'mongoose';
export const checkChannelMember = async (req, res, next) => {
  try {
    if (!mongoose.isObjectIdOrHexString(req.params.channelId)) {
      return res.status(400).json({ success: false, message: 'Invalid channel ID' });
    }
    const channel = await Channel.findById(req.params.channelId);
    if (!channel) {
      return res.status(404).json({ success: false, message: 'Channel not found' });
    }

    const workspace = await Workspace.findById(channel.workspace);
    if(!workspace){
      return res.status(404).json({ success: false, message: 'Workspace not found'})
    }
    const isMember = workspace?.members.some(
      (m) => m.user.toString() === req.user._id.toString()
    );

    if (!isMember) {
      return res.status(403).json({ success: false, message: 'Not a member of this workspace' });
    }

    next();
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};