import Message from '../models/message.model.js';
import mongoose from 'mongoose';

export const sendMessage = async (req, res) => {
  try {
    const { content } = req.body;
    const { channelId } = req.params;

    const message = await Message.create({
      channel: channelId,
      sender: req.user._id,
      content
    });

    const populatedMessage = await message.populate('sender', 'name avatar');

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

    const query = { channel: channelId };

    if (cursor) {
      // "give me messages created BEFORE this cursor message"
      const cursorMessage = await Message.findById(cursor);
        if (!cursorMessage) {
    return res.status(400).json({ success: false, message: 'Invalid cursor' });
  }
      query.createdAt = { $lt: cursorMessage.createdAt };
    }

    const messages = await Message.find(query)
      .sort({ createdAt: -1 }) // newest first
      .limit(parseInt(limit))
      .populate('sender', 'name avatar');

    const nextCursor = messages.length > 0 ? messages[messages.length - 1]._id : null;

    res.status(200).json({
      success: true,
      messages: messages.reverse(), // reverse so frontend shows oldest-to-newest within this page
      nextCursor,
      hasMore: messages.length === parseInt(limit)
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};