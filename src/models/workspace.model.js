import mongoose from 'mongoose'

const workspaceSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    description: {
        type: String,
        default: ''
    },
    owner: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User', required: true
    },
     members: [
    {
      user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
      },
      role: {
        type: String,
        enum: ['owner', 'admin', 'member'],
        default: 'member'
      }
    }
  ]
},
    { timestamps: true });

const workspaceModel = mongoose.model('WorkSpace', workspaceSchema);
export default workspaceModel;