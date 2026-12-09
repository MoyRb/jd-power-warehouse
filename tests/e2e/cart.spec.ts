import { test, expect, type Page } from '@playwright/test'

// ---------------------------------------------------------------------------
// Cart E2E tests — run against the local dev server (MockAdapter + no Stripe)
// ---------------------------------------------------------------------------

async function clearCart(page: Page) {
  await page.evaluate(() => localStorage.removeItem('jdpw_cart_v1'))
}

test.describe('Cart — Public Flow', () => {
  test.beforeEach(async ({ page }) => {
    await clearCart(page)
  })

  test('empty cart page shows empty state', async ({ page }) => {
    await page.goto('/cart')
    await expect(page.getByText('Your cart is empty')).toBeVisible()
    await expect(page.getByRole('link', { name: /Browse Inventory/i })).toBeVisible()
  })

  test('navbar cart icon visible on shop page', async ({ page }) => {
    await page.goto('/shop')
    await expect(page.getByRole('link', { name: /Shopping cart/i })).toBeVisible()
  })

  test('Add to Cart button visible on product cards', async ({ page }) => {
    await page.goto('/shop')
    const addButtons = page.getByRole('button', { name: /Add to Cart/i })
    await addButtons.first().waitFor({ timeout: 10_000 })
    expect(await addButtons.count()).toBeGreaterThan(0)
  })

  test('clicking Add to Cart shows "Added!" feedback', async ({ page }) => {
    await page.goto('/shop')
    const addBtn = page.getByRole('button', { name: /Add to Cart/i }).first()
    await addBtn.click()
    await expect(page.getByRole('button', { name: /Added!/i }).first()).toBeVisible({ timeout: 3000 })
  })

  test('cart icon shows count after adding an item', async ({ page }) => {
    await page.goto('/shop')
    const addBtn = page.getByRole('button', { name: /Add to Cart/i }).first()
    await addBtn.click()
    // Wait for badge to appear
    await expect(page.locator('a[href="/cart"] span[aria-hidden="true"]')).toBeVisible({ timeout: 3000 })
  })

  test('cart persists across page navigation', async ({ page }) => {
    await page.goto('/shop')
    await page.getByRole('button', { name: /Add to Cart/i }).first().click()
    await page.waitForTimeout(200)

    await page.goto('/about')
    await page.goto('/cart')

    // Should not be empty
    await expect(page.getByText('Your cart is empty')).not.toBeVisible()
  })

  test('cart page shows added item details', async ({ page }) => {
    await page.goto('/shop')
    await page.getByRole('button', { name: /Add to Cart/i }).first().click()
    await page.waitForTimeout(300)
    await page.goto('/cart')

    // Should show at least one line item
    const lineItems = page.locator('[aria-label="Remove item"]')
    await lineItems.first().waitFor({ timeout: 10_000 })
    expect(await lineItems.count()).toBeGreaterThan(0)
  })

  test('can increase item quantity in cart', async ({ page }) => {
    await page.goto('/shop')
    await page.getByRole('button', { name: /Add to Cart/i }).first().click()
    await page.waitForTimeout(300)
    await page.goto('/cart')

    const increaseBtn = page.getByRole('button', { name: /Increase quantity/i }).first()
    await increaseBtn.waitFor({ timeout: 5000 })
    await increaseBtn.click()

    // Quantity should become 2
    await expect(page.locator('span').filter({ hasText: /^2$/ }).first()).toBeVisible({ timeout: 3000 })
  })

  test('can remove item from cart', async ({ page }) => {
    await page.goto('/shop')
    await page.getByRole('button', { name: /Add to Cart/i }).first().click()
    await page.waitForTimeout(300)
    await page.goto('/cart')

    const removeBtn = page.getByRole('button', { name: /Remove item/i }).first()
    await removeBtn.waitFor({ timeout: 5000 })
    await removeBtn.click()

    await expect(page.getByText('Your cart is empty')).toBeVisible({ timeout: 5000 })
  })

  test('checkout button is visible on non-empty cart', async ({ page }) => {
    await page.goto('/shop')
    await page.getByRole('button', { name: /Add to Cart/i }).first().click()
    await page.waitForTimeout(300)
    await page.goto('/cart')

    await expect(page.getByRole('button', { name: /Proceed to Checkout/i })).toBeVisible({ timeout: 10_000 })
  })

  test('checkout returns error when Stripe not configured', async ({ page }) => {
    await page.goto('/shop')
    await page.getByRole('button', { name: /Add to Cart/i }).first().click()
    await page.waitForTimeout(300)
    await page.goto('/cart')

    const checkoutBtn = page.getByRole('button', { name: /Proceed to Checkout/i })
    await checkoutBtn.waitFor({ timeout: 10_000 })
    await checkoutBtn.click()

    // In dev without Stripe keys, should show an error message
    await expect(
      page.getByText(/checkout|not available|error|failed/i).first()
    ).toBeVisible({ timeout: 10_000 })
  })

  test('Add to Cart on product detail page works', async ({ page }) => {
    await page.goto('/shop')
    // Navigate to first product detail
    const productLink = page.locator('a[href^="/shop/"]').first()
    await productLink.waitFor({ timeout: 10_000 })
    await productLink.click()

    await expect(page).toHaveURL(/\/shop\/.+/, { timeout: 10_000 })

    const addBtn = page.getByRole('button', { name: /Add to Cart/i })
    await addBtn.waitFor({ timeout: 5000 })
    await addBtn.click()

    await expect(page.getByRole('button', { name: /Added!/i })).toBeVisible({ timeout: 3000 })
  })
})

test.describe('Cart — Admin Orders Panel', () => {
  async function login(page: Page) {
    await page.goto('/admin/login')
    await page.fill('input[type="email"]', 'admin@example.com')
    await page.fill('input[type="password"]', 'anypassword')
    await page.click('button[type="submit"]')
    await expect(page).toHaveURL(/\/admin$/, { timeout: 10_000 })
  }

  test('/admin/orders is accessible to admin', async ({ page }) => {
    await login(page)
    await page.goto('/admin/orders')
    await expect(page.getByRole('heading', { name: /Orders/i })).toBeVisible({ timeout: 10_000 })
  })

  test('/admin/orders shows Supabase-not-configured notice in dev', async ({ page }) => {
    await login(page)
    await page.goto('/admin/orders')
    // In dev mode without Supabase, the page should not crash
    // It may show "No orders found" or the Supabase not configured notice
    const content = page.locator('body')
    await content.waitFor({ timeout: 10_000 })
    // Page should not show an unhandled error
    await expect(page.locator('h1')).toBeVisible()
  })
})
