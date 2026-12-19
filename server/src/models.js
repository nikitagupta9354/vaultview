import mongoose from 'mongoose';
const { Schema, model } = mongoose;
const Id = Schema.Types.ObjectId;

export const User = model('User', new Schema({
  name: String, email: { type: String, unique: true }, hash: String,
}, { timestamps: true }));

export const FileDoc = model('File', new Schema({
  owner: { type: Id, index: true }, name: String, mime: String, size: Number, stored: String,
}, { timestamps: true }));

export const Share = model('Share', new Schema({
  file: { type: Id, index: true }, owner: Id, token: { type: String, unique: true }, label: String,
  expiresAt: Date, maxViews: { type: Number, default: null }, views: { type: Number, default: 0 },
  allowDownload: { type: Boolean, default: false }, passHash: String, revoked: { type: Boolean, default: false },
}, { timestamps: true }));

export const Log = model('Log', new Schema({
  file: { type: Id, index: true }, owner: Id, share: Id, type: String, who: String, meta: String,
}, { timestamps: true }));
