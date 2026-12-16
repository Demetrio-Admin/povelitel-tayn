import './catalogueUI.css';

// Keep the receipt and its workshop shortcut, but don't mix a permanent
// purchase into the next things to buy. A disclosure uses the same sheet.
export function purchasedSection(scope,rows,{open=false,count=rows.length}={}){
  return `<details class="catalog-owned" data-owned-scope="${scope}"${open?' open':''}>
    <summary><span>Куплено</span><b>${count}</b></summary>
    <div class="catalog-owned-list">${rows.length?rows.join(''):'<p class="small">В этом разделе пока нет покупок.</p>'}</div>
  </details>`;
}
export const purchasedIsOpen=scope=>!!document.querySelector('.sheet [data-owned-scope="'+scope+'"]')?.open;
