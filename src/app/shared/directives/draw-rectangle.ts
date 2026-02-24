import { Directive, ElementRef, EventEmitter, HostListener, Input, Output, Renderer2, SimpleChanges, OnChanges } from '@angular/core';
import { Rectangle } from '../../core/models/selection.model';

@Directive({
  selector: '[appDrawRectangle]',
  standalone: true,
})
export class DrawRectangleDirective implements OnChanges {

  @Input() drawingEnabled = true;
  @Input() existingRectangles: Rectangle[] = [];
  @Input() selectedRectId: string | null = null;

  @Output() rectangleDrawn = new EventEmitter<Rectangle>();
  @Output() rectangleUpdated = new EventEmitter<Rectangle>();
  @Output() rectangleResized = new EventEmitter<Rectangle>();
  @Output() rectangleSelected = new EventEmitter<string>(); // Emit when rectangle is selected for resizing

  // Drawing states
  private isDrawing = false;
  private isResizing = false;
  private selectedRectIdInternal: string | null = null;
  private resizeHandle: string | null = null; // 'nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'
  
  // Position tracking
  private startX = 0;
  private startY = 0;
  private startWidth = 0;
  private startHeight = 0;
  private startRectX = 0;
  private startRectY = 0;
  
  private currentRect: Rectangle | null = null;
  private overlayDiv: HTMLDivElement | null = null;

  private readonly HANDLE_SIZE = 10; // Size of resize handles in pixels
  private readonly MIN_SIZE = 20;     // Minimum rectangle size

  constructor(
    private el: ElementRef,
    private renderer: Renderer2
  ) {}

  ngOnChanges(changes: SimpleChanges) {
    if (changes['existingRectangles'] || changes['selectedRectId']) {
      this.drawAllRectangles();
    }
  }

  @HostListener('mousedown', ['$event'])
  onMouseDown(event: MouseEvent) {
    if (!this.drawingEnabled) return;

    const bounds = this.el.nativeElement.getBoundingClientRect();
    const mouseX = event.clientX - bounds.left;
    const mouseY = event.clientY - bounds.top;

    // Check if clicking on a resize handle of selected rectangle (for resizing)
    if (this.selectedRectId) {
      const selectedRect = this.existingRectangles.find(r => r.id === this.selectedRectId);
      if (selectedRect) {
        const handle = this.getHandleAt(mouseX, mouseY, selectedRect);
        if (handle) {
          // Start resizing - don't draw new rectangle
          this.isResizing = true;
          this.selectedRectIdInternal = this.selectedRectId;
          this.resizeHandle = handle;
          
          this.startX = mouseX;
          this.startY = mouseY;
          this.startWidth = selectedRect.width;
          this.startHeight = selectedRect.height;
          this.startRectX = selectedRect.x;
          this.startRectY = selectedRect.y;
          
          this.rectangleUpdated.emit(selectedRect);
          return;
        }
      }
    }

    // Click anywhere else (including inside rectangles) - start drawing new rectangle
    // But first, check if we need to select a rectangle for later resizing
    const clickedRect = this.getRectangleAt(mouseX, mouseY);
    if (clickedRect && !event.shiftKey) {
      // Just select it for resizing, but still allow drawing
      this.rectangleSelected.emit(clickedRect.id);
    } else if (!clickedRect) {
      // Click on empty space - deselect all
      this.rectangleSelected.emit(null as any);
    }
    
    // ALWAYS start drawing new rectangle regardless of where you click
    this.isDrawing = true;
    this.startX = mouseX;
    this.startY = mouseY;
    this.selectedRectIdInternal = null;

    this.currentRect = {
      id: 'temp-' + Date.now().toString(),
      x: mouseX,
      y: mouseY,
      width: 0,
      height: 0
    };
  }

  @HostListener('mousemove', ['$event'])
  onMouseMove(event: MouseEvent) {
    const bounds = this.el.nativeElement.getBoundingClientRect();
    const mouseX = event.clientX - bounds.left;
    const mouseY = event.clientY - bounds.top;

    // Handle resizing (priority)
    if (this.isResizing && this.selectedRectIdInternal && this.resizeHandle) {
      this.resizeRectangle(this.selectedRectIdInternal, mouseX, mouseY);
      
      const updatedRect = this.existingRectangles.find(r => r.id === this.selectedRectIdInternal);
      if (updatedRect) {
        this.rectangleUpdated.emit(updatedRect);
      }
      
      this.drawAllRectangles();
      return;
    }

    // Handle drawing new rectangle
    if (this.isDrawing && this.currentRect) {
      this.currentRect.width = mouseX - this.startX;
      this.currentRect.height = mouseY - this.startY;

      const normalized = this.normalizeRectangle(this.currentRect);
      this.rectangleUpdated.emit(normalized);
      this.drawCurrentRectangle(normalized);
    }
  }

  @HostListener('mouseup')
  onMouseUp() {
    // Handle resize completion
    if (this.isResizing && this.selectedRectIdInternal) {
      const rect = this.existingRectangles.find(r => r.id === this.selectedRectIdInternal);
      if (rect) {
        this.rectangleResized.emit(rect);
      }
      this.isResizing = false;
      this.resizeHandle = null;
      this.selectedRectIdInternal = null;
      this.drawAllRectangles();
      return;
    }

    // Handle drawing completion
    if (this.isDrawing && this.currentRect) {
      const normalized = this.normalizeRectangle(this.currentRect);

      if (normalized.width > this.MIN_SIZE && normalized.height > this.MIN_SIZE) {
        // Create a new ID for permanent rectangle
        normalized.id = Date.now().toString();
        this.rectangleDrawn.emit(normalized);
      }
    }

    // Reset all states
    this.isDrawing = false;
    this.selectedRectIdInternal = null;
    this.currentRect = null;
    
    // Redraw all rectangles
    this.drawAllRectangles();
  }

  @HostListener('mouseleave')
  onMouseLeave() {
    // Cancel any ongoing operation when mouse leaves
    this.isDrawing = false;
    this.isResizing = false;
    this.resizeHandle = null;
    this.selectedRectIdInternal = null;
    this.currentRect = null;
    
    this.drawAllRectangles();
  }

  // Find which handle is at given coordinates (for resizing)
  private getHandleAt(x: number, y: number, rect: Rectangle): string | null {
    const handles: { [key: string]: [number, number] } = {
      'nw': [rect.x, rect.y],
      'n': [rect.x + rect.width/2, rect.y],
      'ne': [rect.x + rect.width, rect.y],
      'e': [rect.x + rect.width, rect.y + rect.height/2],
      'se': [rect.x + rect.width, rect.y + rect.height],
      's': [rect.x + rect.width/2, rect.y + rect.height],
      'sw': [rect.x, rect.y + rect.height],
      'w': [rect.x, rect.y + rect.height/2]
    };

    for (const [handle, [hx, hy]] of Object.entries(handles)) {
      if (Math.abs(x - hx) < this.HANDLE_SIZE && Math.abs(y - hy) < this.HANDLE_SIZE) {
        return handle;
      }
    }
    return null;
  }

  // Find rectangle at given coordinates (top-most)
  private getRectangleAt(x: number, y: number): Rectangle | null {
    // Loop from last to first (top-most rectangle last in array)
    for (let i = this.existingRectangles.length - 1; i >= 0; i--) {
      const rect = this.existingRectangles[i];
      if (x >= rect.x && x <= rect.x + rect.width &&
          y >= rect.y && y <= rect.y + rect.height) {
        return rect;
      }
    }
    return null;
  }

  // Resize rectangle based on handle being dragged
  private resizeRectangle(rectId: string, mouseX: number, mouseY: number) {
    const rectIndex = this.existingRectangles.findIndex(r => r.id === rectId);
    if (rectIndex === -1) return;

    const rect = { ...this.existingRectangles[rectIndex] };
    
    switch (this.resizeHandle) {
      case 'nw': // Top-left
        rect.width = this.startWidth + (this.startRectX - mouseX);
        rect.height = this.startHeight + (this.startRectY - mouseY);
        rect.x = mouseX;
        rect.y = mouseY;
        break;
      case 'n': // Top
        rect.height = this.startHeight + (this.startRectY - mouseY);
        rect.y = mouseY;
        break;
      case 'ne': // Top-right
        rect.width = mouseX - this.startRectX;
        rect.height = this.startHeight + (this.startRectY - mouseY);
        rect.y = mouseY;
        break;
      case 'e': // Right
        rect.width = mouseX - this.startRectX;
        break;
      case 'se': // Bottom-right
        rect.width = mouseX - this.startRectX;
        rect.height = mouseY - this.startRectY;
        break;
      case 's': // Bottom
        rect.height = mouseY - this.startRectY;
        break;
      case 'sw': // Bottom-left
        rect.width = this.startWidth + (this.startRectX - mouseX);
        rect.height = mouseY - this.startRectY;
        rect.x = mouseX;
        break;
      case 'w': // Left
        rect.width = this.startWidth + (this.startRectX - mouseX);
        rect.x = mouseX;
        break;
    }

    // Enforce minimum size
    if (rect.width < this.MIN_SIZE) rect.width = this.MIN_SIZE;
    if (rect.height < this.MIN_SIZE) rect.height = this.MIN_SIZE;
    
    // Keep within bounds
    const bounds = this.el.nativeElement.getBoundingClientRect();
    if (rect.x < 0) rect.x = 0;
    if (rect.y < 0) rect.y = 0;
    if (rect.x + rect.width > bounds.width) rect.x = bounds.width - rect.width;
    if (rect.y + rect.height > bounds.height) rect.y = bounds.height - rect.height;

    const normalized = this.normalizeRectangle(rect);
    this.existingRectangles[rectIndex] = normalized;
  }

  // Draw all existing rectangles
  private drawAllRectangles() {
    this.clearOverlay();

    if (!this.existingRectangles || this.existingRectangles.length === 0) {
      return;
    }

    const overlay = this.renderer.createElement('div');
    this.renderer.setStyle(overlay, 'position', 'absolute');
    this.renderer.setStyle(overlay, 'top', '0');
    this.renderer.setStyle(overlay, 'left', '0');
    this.renderer.setStyle(overlay, 'width', '100%');
    this.renderer.setStyle(overlay, 'height', '100%');
    this.renderer.setStyle(overlay, 'pointerEvents', 'none');

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', '100%');

    this.existingRectangles.forEach(rect => {
      const isSelected = rect.id === this.selectedRectId;
      // Use rectangle's own color, or fallback to blue, or orange if selected
      let color = rect.color || '#2196F3';
      if (isSelected) {
        color = '#FFA500'; // Orange for selected
      }
      this.drawRectangleOnSVG(svg, rect, color, isSelected);
    });

    overlay.appendChild(svg);
    this.renderer.appendChild(this.el.nativeElement, overlay);
    this.overlayDiv = overlay;
  }

  // Draw current rectangle being drawn (live preview)
  private drawCurrentRectangle(rect: Rectangle) {
    this.clearOverlay();

    const overlay = this.renderer.createElement('div');
    this.renderer.setStyle(overlay, 'position', 'absolute');
    this.renderer.setStyle(overlay, 'top', '0');
    this.renderer.setStyle(overlay, 'left', '0');
    this.renderer.setStyle(overlay, 'width', '100%');
    this.renderer.setStyle(overlay, 'height', '100%');
    this.renderer.setStyle(overlay, 'pointerEvents', 'none');

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', '100%');

    // Draw current rectangle with pink color and handles
    this.drawRectangleOnSVG(svg, rect, '#FF4081', true);

    overlay.appendChild(svg);
    this.renderer.appendChild(this.el.nativeElement, overlay);
    this.overlayDiv = overlay;
  }

  // Draw a single rectangle on SVG
  private drawRectangleOnSVG(svg: SVGElement, rect: Rectangle, color: string, showHandles: boolean = false) {
    const normalized = this.normalizeRectangle(rect);
    
    // Draw the rectangle
    const svgRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    svgRect.setAttribute('x', normalized.x.toString());
    svgRect.setAttribute('y', normalized.y.toString());
    svgRect.setAttribute('width', normalized.width.toString());
    svgRect.setAttribute('height', normalized.height.toString());
    svgRect.setAttribute('stroke', color);
    svgRect.setAttribute('stroke-width', showHandles ? '3' : '2');
    svgRect.setAttribute('fill', this.hexToRgba(color, 0.2)); // Fill with same color at 20% opacity
    
    if (showHandles) {
      svgRect.setAttribute('stroke-dasharray', '5,5'); // Dashed line for live preview
    }
    svg.appendChild(svgRect);

    // Draw resize handles only if selected or being drawn
    if (showHandles) {
      // 8 handles: corners and edge centers
      const handlePositions = [
        { x: normalized.x, y: normalized.y }, // NW
        { x: normalized.x + normalized.width/2, y: normalized.y }, // N
        { x: normalized.x + normalized.width, y: normalized.y }, // NE
        { x: normalized.x + normalized.width, y: normalized.y + normalized.height/2 }, // E
        { x: normalized.x + normalized.width, y: normalized.y + normalized.height }, // SE
        { x: normalized.x + normalized.width/2, y: normalized.y + normalized.height }, // S
        { x: normalized.x, y: normalized.y + normalized.height }, // SW
        { x: normalized.x, y: normalized.y + normalized.height/2 } // W
      ];

      handlePositions.forEach(pos => {
        const handle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        handle.setAttribute('cx', pos.x.toString());
        handle.setAttribute('cy', pos.y.toString());
        handle.setAttribute('r', '5');
        handle.setAttribute('fill', 'white');
        handle.setAttribute('stroke', color);
        handle.setAttribute('stroke-width', '2');
        svg.appendChild(handle);
      });
    }
  }

  // Helper to convert hex color to rgba
  private hexToRgba(hex: string, alpha: number): string {
    // Remove # if present
    hex = hex.replace('#', '');
    
    // Parse hex values
    const r = parseInt(hex.substring(0, 2), 16);
    const g = parseInt(hex.substring(2, 4), 16);
    const b = parseInt(hex.substring(4, 6), 16);
    
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  // Clear the overlay
  private clearOverlay() {
    if (this.overlayDiv !== null) {
      this.renderer.removeChild(this.el.nativeElement, this.overlayDiv);
      this.overlayDiv = null;
    }
  }

  // Normalize rectangle (handle negative width/height)
  private normalizeRectangle(rect: Rectangle): Rectangle {
    return {
      id: rect.id,
      x: rect.width < 0 ? rect.x + rect.width : rect.x,
      y: rect.height < 0 ? rect.y + rect.height : rect.y,
      width: Math.abs(rect.width),
      height: Math.abs(rect.height),
      color: rect.color // Preserve color
    };
  }
}