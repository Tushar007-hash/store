const mongoose = require("mongoose");

const CATEGORIES = ["organizers", "kitchen", "cleaning", "home", "car", "bathroom"];

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, "Product name is required"], trim: true, maxlength: [140, "Name is too long"] },
    category: { type: String, required: [true, "Category is required"], enum: { values: CATEGORIES, message: "Unknown category" } },
    price: { type: Number, required: [true, "Price is required"], min: [1, "Price must be at least 1"] },
    mrp: { type: Number, min: 0, default: 0 },
    stock: {
      type: Number, required: true, min: [0, "Stock cannot be negative"], default: 0,
      validate: { validator: Number.isInteger, message: "Stock must be a whole number" },
    },
    description: { type: String, trim: true, maxlength: [2000, "Description is too long"], default: "" },
    highlights: { type: [String], default: [] },
    images: {
      type: [String], default: [],
      validate: [
        { validator: a => a.length <= 6, message: "You can add up to 6 images" },
        { validator: a => a.every(u => /^https?:\/\//i.test(u)), message: "Image links must start with http:// or https://" },
      ],
    },
    featured: { type: Boolean, default: false },
  },
  {
    timestamps: true,
    toJSON: {
      transform(doc, ret) { ret.id = ret._id.toString(); delete ret._id; delete ret.__v; return ret; },
    },
  }
);

// If no original price (MRP) is given, or it is below the selling price, use the selling price.
productSchema.pre("validate", function () {
  if (!this.mrp || this.mrp < this.price) this.mrp = this.price;
});

module.exports = mongoose.model("Product", productSchema);
module.exports.CATEGORIES = CATEGORIES;
