import { Component, ElementRef, ViewChild, AfterViewInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Rectangle, Selection } from '../../core/models/selection.model';
import { ImageService } from '../../core/services/image';
import { ImageSelectorComponent } from '../image-selector/image-selector';
import { DrawRectangleDirective } from '../../shared/directives/draw-rectangle';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule, ImageSelectorComponent, DrawRectangleDirective],
  templateUrl: './home.html',
  styleUrls: ['./home.scss']
})
export class HomeComponent implements AfterViewInit {
  @ViewChild('imageElement') imageElement!: ElementRef<HTMLImageElement>;
  @ViewChild(DrawRectangleDirective) drawDirective!: DrawRectangleDirective;

  Math = Math;
  currentImage: string = '';

  // Color palette for rectangles
  private colors = [
    '#FF6B6B', // Red
    '#4ECDC4', // Teal
    '#45B7D1', // Blue
    '#96CEB4', // Green
    '#FFEAA7', // Yellow
    '#D4A5A5', // Pink
    '#9B59B6', // Purple
    '#3498DB', // Bright Blue
    '#E67E22', // Orange
    '#2ECC71', // Emerald
    '#F1C40F', // Sunflower
    '#E74C3C'  // Crimson
  ];

  liveRectangle: Rectangle | null = null;
  rectangles: Rectangle[] = [];
  selectedRectangles: Selection[] = [];
  drawingEnabled = true;
  selectedRectId: string | null = null;

  constructor(private imageService: ImageService) {}

  ngAfterViewInit() {
    console.log('View initialized');
  }

  // Get next color in sequence
  private getNextColor(): string {
    return this.colors[this.rectangles.length % this.colors.length];
  }

  onImageSelected(imagePath: string) {
    this.currentImage = imagePath;
    this.clearSelections();
  }

  // Click on image to deselect
  onImageClick() {
    this.selectedRectId = null;
    this.liveRectangle = null;
    if (this.drawDirective) {
      // Force directive to update
      setTimeout(() => {
        this.rectangles = [...this.rectangles];
      }, 10);
    }
  }

  // Click on box card to select
  onBoxClick(id: string) {
    this.selectedRectId = id;
    const rect = this.rectangles.find(r => r.id === id);
    if (rect) {
      this.liveRectangle = rect;
    }
  }

  onRectanglesUpdated(rect: Rectangle) {
    this.liveRectangle = rect;
    
    const index = this.rectangles.findIndex(r => r.id === rect.id);
    if (index !== -1) {
      // Preserve the color when updating
      const color = this.rectangles[index].color;
      this.rectangles[index] = { ...rect, color };
      this.rectangles = [...this.rectangles];
    }
  }

  onRectangleDrawn(rectangle: Rectangle) {
    // Add a color to the new rectangle
    const coloredRectangle = {
      ...rectangle,
      color: this.getNextColor()
    };
    
    this.rectangles = [...this.rectangles, coloredRectangle];
    this.liveRectangle = null;
    this.selectedRectId = coloredRectangle.id; // Auto-select new rectangle
    this.cropSelectedObject(coloredRectangle);
  }

  onRectangleResized(rectangle: Rectangle) {
    const index = this.rectangles.findIndex(r => r.id === rectangle.id);
    if (index !== -1) {
      // Preserve the color when resizing
      const color = this.rectangles[index].color;
      this.rectangles[index] = { ...rectangle, color };
      this.updateCroppedForSingleRectangle({ ...rectangle, color });
    }
    this.liveRectangle = null;
  }

  onRectangleSelected(id: string) {
    this.selectedRectId = id;
    if (id) {
      const rect = this.rectangles.find(r => r.id === id);
      if (rect) {
        this.liveRectangle = rect;
      }
    } else {
      this.liveRectangle = null;
    }
  }

  async cropSelectedObject(rectangle: Rectangle) {
    if (!this.imageElement?.nativeElement) return;

    try {
      const imageData = await this.imageService.cropImage(
        this.imageElement.nativeElement,
        rectangle
      );

      this.selectedRectangles = [
        ...this.selectedRectangles,
        { rectangle, imageData }
      ];
    } catch (error) {
      console.error('Error cropping image:', error);
    }
  }

  async updateAllCroppedObjects() {
    if (!this.imageElement?.nativeElement) return;
    
    const selections: Selection[] = [];
    for (const rect of this.rectangles) {
      try {
        const imageData = await this.imageService.cropImage(
          this.imageElement.nativeElement, 
          rect
        );
        selections.push({ rectangle: rect, imageData });
      } catch (error) {
        console.error('Error cropping image:', error);
      }
    }
    this.selectedRectangles = selections;
  }

  async updateCroppedForSingleRectangle(rectangle: Rectangle) {
    if (!this.imageElement?.nativeElement) return;
    
    try {
      const imageData = await this.imageService.cropImage(
        this.imageElement.nativeElement,
        rectangle
      );
      
      const selectionIndex = this.selectedRectangles.findIndex(
        s => s.rectangle.id === rectangle.id
      );
      
      if (selectionIndex !== -1) {
        this.selectedRectangles[selectionIndex] = { rectangle, imageData };
        this.selectedRectangles = [...this.selectedRectangles];
      }
    } catch (error) {
      console.error('Error updating cropped image:', error);
    }
  }

  clearSelections() {
    this.rectangles = [];
    this.selectedRectangles = [];
    this.liveRectangle = null;
    this.selectedRectId = null;
  }

  removeSelection(id: string) {
    this.rectangles = this.rectangles.filter(r => r.id !== id);
    this.selectedRectangles =
      this.selectedRectangles.filter(s => s.rectangle.id !== id);
    
    if (this.selectedRectId === id) {
      this.selectedRectId = null;
    }
  }

  editSelection(id: string) {
    const selection = this.selectedRectangles.find(s => s.rectangle.id === id);
    if (selection) {
      this.selectedRectId = id;
      this.liveRectangle = selection.rectangle;
    }
  }

  exportSelections() {
    const exportData = this.selectedRectangles.map((selection, index) => ({
      id: selection.rectangle.id,
      selection_number: index + 1,
      coordinates: {
        x: Math.round(selection.rectangle.x),
        y: Math.round(selection.rectangle.y),
        width: Math.round(selection.rectangle.width),
        height: Math.round(selection.rectangle.height)
      },
      color: selection.rectangle.color,
      image_data: selection.imageData
    }));

    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `selections-${new Date().toISOString()}.json`;
    link.click();
    window.URL.revokeObjectURL(url);
  }

  getCurrentRectangle(): Rectangle | null {
    return this.liveRectangle;
  }
}