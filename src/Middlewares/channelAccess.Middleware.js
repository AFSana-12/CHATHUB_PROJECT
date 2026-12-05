import Channel from '../models/channel.model.js'
import Workspace from '../models/workspace.model.js';

export const checkChannelMember = async (req, res, next) => {
  try {
    const channel = await Channel.findById(req.params.channelId);
    if (!channel) {
      return res.status(404).json({ success: false, message: 'Channel not found' });
    }

    const workspace = await Workspace.findById(channel.workspace);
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