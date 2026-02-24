import { Injectable } from '@angular/core';
import { Rectangle } from '../models/selection.model';

@Injectable({
  providedIn: 'root'
})
export class ImageService {
private sampleImages = [
  { id: 1, name: 'Sample 1', path: '/assets/images/sample1.jpg' },
  { id: 2, name: 'Sample 2', path: '/assets/images/sample2.jpg' },
  { id: 3, name: 'Sample 3', path: '/assets/images/sample3.jpg' }
];

  constructor() { }

  // Method to get sample images
  getSampleImages() {
    return this.sampleImages;
  }

  // Method to crop image based on rectangle coordinates
  cropImage(imageElement: HTMLImageElement, rectangle: Rectangle): Promise<string> {
    return new Promise((resolve, reject) => {
      try {
        // Create a canvas element to draw the cropped image
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        
        if (!context) {
          reject('Could not get canvas context');
          return;
        }

        // Calculate the scaling factor between displayed image and actual image
        const scaleX = imageElement.naturalWidth / imageElement.width;
        const scaleY = imageElement.naturalHeight / imageElement.height;
        
        // Set canvas size to the cropped area size (using actual image dimensions)
        canvas.width = rectangle.width * scaleX;
        canvas.height = rectangle.height * scaleY;
        
        // Draw the cropped portion on the canvas
        context.drawImage(
          imageElement,
          rectangle.x * scaleX,      // Source X
          rectangle.y * scaleY,      // Source Y
          rectangle.width * scaleX,  // Source width
          rectangle.height * scaleY, // Source height
          0,                         // Destination X
          0,                         // Destination Y
          canvas.width,              // Destination width
          canvas.height              // Destination height
        );
        
        // Convert canvas to data URL (base64 image)
        const croppedImageData = canvas.toDataURL('image/jpeg');
        resolve(croppedImageData);
        
      } catch (error) {
        reject(error);
      }
    });
  }
}