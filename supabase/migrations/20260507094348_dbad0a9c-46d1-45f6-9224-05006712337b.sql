
-- Recipes: link products to ingredients with consumption per unit sold
CREATE TABLE public.recipes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  product_id UUID NOT NULL,
  ingredient_id UUID NOT NULL,
  quantity NUMERIC NOT NULL CHECK (quantity > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (product_id, ingredient_id)
);

ALTER TABLE public.recipes ENABLE ROW LEVEL SECURITY;

CREATE POLICY recipes_read_auth ON public.recipes FOR SELECT TO authenticated USING (true);
CREATE POLICY recipes_admin_write ON public.recipes FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER trg_recipes_updated_at BEFORE UPDATE ON public.recipes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX idx_recipes_product ON public.recipes(product_id);
CREATE INDEX idx_recipes_ingredient ON public.recipes(ingredient_id);

-- Auto-decrement ingredients when an order item is created
CREATE OR REPLACE FUNCTION public.consume_ingredients_on_order_item()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r RECORD;
  consumed NUMERIC;
BEGIN
  FOR r IN
    SELECT ingredient_id, quantity FROM public.recipes WHERE product_id = NEW.product_id
  LOOP
    consumed := r.quantity * NEW.quantity;
    UPDATE public.ingredients
      SET quantity = quantity - consumed,
          updated_at = now()
      WHERE id = r.ingredient_id;
    INSERT INTO public.stock_movements (item_type, ingredient_id, movement_type, quantity, note, created_by)
    VALUES ('ingredient', r.ingredient_id, 'sortie', consumed,
            'Vente auto (commande ' || NEW.order_id || ')',
            (SELECT server_id FROM public.orders WHERE id = NEW.order_id));
  END LOOP;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_consume_ingredients_on_order_item
AFTER INSERT ON public.order_items
FOR EACH ROW EXECUTE FUNCTION public.consume_ingredients_on_order_item();
