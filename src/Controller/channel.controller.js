import Channel from '../models/channel.model.js';
import mongoose from 'mongoose'
import Workspace from '../models/workspace.model.js'
export const createChannel = async (req, res) => {
  try {
    const { name } = req.body;
    if (!name || !name.trim()) {
  return res.status(400).json({ success: false, message: 'Channel name is required' });
}
    const { workspaceId } = req.params;
    if (!mongoose.isValidObjectId(workspaceId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid workspace ID'
      });
    }
    const workspace = await Workspace.findById(workspaceId);
    if (!workspace) {
      return res.status(404).json({
        success: false,
        message: 'Workspace not found'
      });
    }

    const existingChannel = await Channel.findOne({
      name,
      workspace: workspaceId
    })
    if (existingChannel) {
      return res.status(400).json({ success: false, message: 'Channel already exists' });
    }
    const channel = await Channel.create({
      name,
      workspace: workspaceId,
      createdBy: req.user._id
    });

    res.status(201).json({ success: true, channel });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getChannels = async (req, res) => {
  try {
    const { workspaceId } = req.params;
    const channels = await Channel.find({ workspace: workspaceId });
    res.status(200).json({ success: true, channels });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};