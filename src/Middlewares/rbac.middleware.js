import Workspace from '../models/workspace.model.js';
import mongoose from 'mongoose';
export const checkWorkspaceRole = (allowedRoles) => {
  return async (req, res, next) => {
    try {
      const workspaceId = req.params.workspaceId; // expect :workspaceId in route
      if (!mongoose.isObjectIdOrHexString(workspaceId)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid workspace ID'
        });
      }
      const workspace = await Workspace.findById(workspaceId);

      if (!workspace) {
        return res.status(404).json({ success: false, message: 'Workspace not found' });
      }

      const member = workspace.members.find(
        (m) => m.user.toString() === req.user._id.toString()
      );

      if (!member) {
        return res.status(403).json({ success: false, message: 'Not a member of this workspace' });
      }

      if (!allowedRoles.includes(member.role)) {
        return res.status(403).json({ success: false, message: 'Insufficient permissions' });
      }

      req.workspaceRole = member.role; // useful later in controller
      next();
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  };
};