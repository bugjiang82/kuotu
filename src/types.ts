export type AspectRatioType = "1:1" | "16:9" | "9:16" | "4:3" | "free";

export interface ImageMeta {
  src: string; // Base64 or object URL
  width: number;
  height: number;
  name: string;
  size: number;
  type: string;
}

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface OutpaintRequest {
  originalImage: string; // Base64
  paddedImage: string; // Base64 (original scaled and padded in box)
  prompt: string;
  modelName: string;
  config: {
    aspectRatio: "1:1" | "3:4" | "4:3" | "9:16" | "16:9";
  };
}

export interface OutpaintResponse {
  success: boolean;
  imageUrl: string;
  info?: string;
  error?: string;
}

export type HandleType = "n" | "s" | "e" | "w" | "nw" | "ne" | "sw" | "se";
