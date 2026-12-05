import Workspace from '../models/workspace.model.js';
import User from '../models/User.model.js';
import mongoose from "mongoose"
// Create a new workspace — creator becomes 'owner'
export const createWorkspace = async (req, res) => {
  try {
    const { name } = req.body;

    const workspace = await Workspace.create({
      name,
      owner: req.user._id,
      members: [{ user: req.user._id, role: 'owner' }]
    });

    res.status(201).json({ success: true, workspace });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Add a member to workspace (admin/owner only)
export const addMember = async (req, res) => {
  try {
    const { userId, role } = req.body;
    if (!mongoose.isObjectIdOrHexString(userId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid user ID'
      });
    }
    const requestedRole = role ?? 'member';

    if (!['member', 'admin'].includes(requestedRole)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid member role'
      });
    }
    if (
      requestedRole === 'admin' &&
      req.workspaceRole !== 'owner'
    ) {
      return res.status(403).json({
        success: false,
        message: 'Only the owner can assign the admin role'
      });
    }
    const targetUser = await User.findById(userId);

    if (!targetUser) {
      return res.status(404).json({
        success: false,
        message: 'Target user not found'
      });
    }
    const workspace = await Workspace.findById(req.params.workspaceId);
    if (!workspace) {
      return res.status(404).json({
        success: false,
        message: "Workspace not found"
      });
    }
    const alreadyMember = workspace.members.some(
      (m) => m.user.toString() === userId
    );
    if (alreadyMember) {
      return res.status(400).json({ success: false, message: 'User already a member' });
    }

    workspace.members.push({
      user: targetUser._id,
      role: requestedRole || 'member'
    });
    await workspace.save();

    res.status(200).json({ success: true, workspace });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Get all workspaces the logged-in user belongs to
export const getMyWorkspaces = async (req, res) => {
  try {
    const workspaces = await Workspace.find({ 'members.user': req.user._id });
    res.status(200).json({ success: true, workspaces });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};       