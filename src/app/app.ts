import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HomeComponent } from './features/home/home';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, HomeComponent],
  template: `<app-home></app-home>`
})
export class AppComponent {
  title = 'object-selector';
}