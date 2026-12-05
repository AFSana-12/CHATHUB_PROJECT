import mongoose from "mongoose";
import bcrypt from "bcryptjs"
const userSchema = new mongoose.Schema({
 userName: {
    type: String,
    required: true,
    
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },
  password: {
    type: String,
    required: function () {
      return !this.googleId; // password not required if OAuth user
    }
  },
   googleId: {
    type: String, // filled later in Phase 2 (OAuth)
    default: null
  },
  avatar: {
    type: String,
    default: ''
  },
  // githubId: { type: String },
  // role: { type: String, enum: ['student', 'admin'], default: 'student' }
}, { timestamps: true });

userSchema.pre('save', async function () {
  if (!this.isModified('password') || !this.password) {
    return;
  }

  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});
userSchema.methods.comparePassword=async function (enterdPassword){
  return await bcrypt.compare(enterdPassword,this.password)
}
const User=mongoose.model('User',userSchema);
export default User;