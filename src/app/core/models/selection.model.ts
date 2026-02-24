export interface Rectangle {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color?: string; // Add optional color property
}

export interface Selection {
  rectangle: Rectangle;
  imageData?: string; // Base64 or blob URL for cropped image
}