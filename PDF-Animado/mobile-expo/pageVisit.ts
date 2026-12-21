// Only one current visit, not a permanent per-document blacklist.
export class PageVisit {
 private page:number|null=null;
 private presented=false;
 reset(){this.page=null;this.presented=false}
 enter(page:number){if(this.page!==page){this.page=page;this.presented=false}}
 has(page:number){return this.page===page&&this.presented}
 mark(page:number){if(this.page===page)this.presented=true}
}
