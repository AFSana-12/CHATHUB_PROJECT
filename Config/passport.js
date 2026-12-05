import passport from "passport";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import User from "../src/models/User.model.js"
passport.use(new GoogleStrategy({
    clientID: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    callbackURL: process.env.GOOGLE_CALLBACK_URL
},
    async (accessToken, refreshToken, profile, done) => {
        try {
            const email = profile.emails?.[0]?.value?.toLowerCase().trim();
            if (!email) {
                return done(new Error('No email returned from Google'), null);
            }
            let existUser = await User.findOne({
                googleId: profile.id
            })

            if (!existUser) {
                existUser = await User.findOne({
                    email: profile.emails[0].value
                })

                if (existUser) {
                    existUser.googleId = profile.id;
                    await existUser.save();
                } else {
                    existUser = await User.create({
                        userName: profile.displayName || email.split('@')[0],
                        email: email,
                        googleId: profile.id,
                        avatar: profile.photos?.[0]?.value || ""
                    })
                }
            }
            done(null, existUser);
        } catch (error) {
            done(error, null);
        }
    }))

export default passport;