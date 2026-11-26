import mongoose from 'mongoose';

const sizeSchema = new mongoose.Schema({ w: Number, h: Number }, { _id: false });

const eventSchema = new mongoose.Schema(
  {
    session_id: { type: String, required: true },
    type: { type: String, required: true, enum: ['page_view', 'click'] },
    page_url: { type: String, required: true },
    page_key: { type: String, required: true },
    timestamp: { type: Date, required: true },
    x: Number,
    y: Number,
    viewport: sizeSchema,
    page: sizeSchema,
  },
  {
    timestamps: { createdAt: 'received_at', updatedAt: false },
  }
);

eventSchema.index({ session_id: 1, timestamp: 1 });
eventSchema.index({ type: 1, page_key: 1, timestamp: -1 });

export default mongoose.model('Event', eventSchema);
