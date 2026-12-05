import mongoose from 'mongoose';

const messageSchema = new mongoose.Schema({
  channel: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Channel',
    required: true
  },
  sender: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  content: {
    type: String,
    required: true,
    trim: true
  },
  fileUrl: {
    type: String,
    default: null 
  }
}, { timestamps: true });

// Index for faster pagination queries (important!)
messageSchema.index({ channel: 1, createdAt: -1 });

export default mongoose.model('Message', messageSchema);