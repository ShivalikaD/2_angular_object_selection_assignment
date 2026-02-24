import { Component, EventEmitter, Output, OnInit } from '@angular/core';
import { ImageService } from '../../core/services/image';

@Component({
  selector: 'app-image-selector',
  templateUrl: './image-selector.html',
  styleUrls: ['./image-selector.scss']
})
export class ImageSelectorComponent implements OnInit {
  @Output() imageSelected = new EventEmitter<string>();
  
  sampleImages: any[] = [];
  selectedImage: string = '';

  constructor(private imageService: ImageService) {}

  ngOnInit() {
    this.sampleImages = this.imageService.getSampleImages();
  }

  onFileSelected(event: any) {
    const file = event.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e: any) => {
        this.selectedImage = e.target.result;
        this.imageSelected.emit(this.selectedImage);
      };
      reader.readAsDataURL(file);
    }
  }

  selectSampleImage(path: string) {
    this.selectedImage = path;
    this.imageSelected.emit(path);
  }
}