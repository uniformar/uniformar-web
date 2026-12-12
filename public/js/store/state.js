import { loadCart } from "./cart.js";

export const storeState = {
  config: {},
  products: [],
  categorias: [],
  filtered: [],
  selected: null,
  selTalle: null,
  galleryIndex: 0,
  showSizeGuide: false,
  lightboxOpen: false,
  cart: loadCart(),
  filters: {
    q: "",
    talle: "",
    cat: "",
    color: "",
    tela: "",
    orden: "orden",
    soloOfertas: false,
    incluirAgotados: false
  }
};

export function resetFiltersState() {
  storeState.filters = {
    q: "",
    talle: "",
    cat: "",
    color: "",
    tela: "",
    orden: "orden",
    soloOfertas: false,
    incluirAgotados: false
  };
}
