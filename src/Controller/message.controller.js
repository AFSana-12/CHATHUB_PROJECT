import Message from '../models/message.model.js';
import mongoose from 'mongoose';

export const sendMessage = async (req, res) => {
  try {
    const { content } = req.body;
    const { channelId } = req.params;
    if (!content || !content.trim()) {
      return res.status(400).json({ success: false, message: 'Message content is required' });
    }
    const message = await Message.create({
      channel: channelId,
      sender: req.user._id,
      content: content.trim()
    });

    const populatedMessage = await message.populate('sender', 'userName avatar');

    res.status(201).json({ success: true, message: populatedMessage });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Get messages with CURSOR-based pagination
export const getMessages = async (req, res) => {
  try {
    const { channelId } = req.params;
    const { cursor, limit = 20 } = req.query; // cursor = last message ID from previous page
    let parsedLimit = parseInt(limit, 10);
    if (Number.isNaN(parsedLimit) || parsedLimit <= 0) {
      parsedLimit = 20;
    }
    parsedLimit = Math.min(parsedLimit, 50);
    const query = { channel: channelId };

    if (cursor) {
      if (!mongoose.isObjectIdOrHexString(cursor)) {
        return res.status(400).json({ success: false, message: 'Invalid cursor' });
      }
      // "give me messages created BEFORE this cursor message"
      const cursorMessage = await Message.findOne({ _id: cursor, channel: channelId });
      if (!cursorMessage) {
        return res.status(400).json({ success: false, message: 'Invalid cursor' });
      }
      query.createdAt = { $lt: cursorMessage.createdAt };
    }

    const messages = await Message.find(query)
      .sort({ createdAt: -1 }) // newest first
      .limit(parsedLimit)
      .populate('sender', 'userName avatar');

    const nextCursor = messages.length > 0 ? messages[messages.length - 1]._id : null;

    res.status(200).json({
      success: true,
      messages: messages.reverse(), // reverse so frontend shows oldest-to-newest within this page
      nextCursor,
      hasMore: messages.length === parsedLimit
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};