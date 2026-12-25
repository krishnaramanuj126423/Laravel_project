<?php

namespace App\Http\Controllers;

use App\Http\Requests\StoreCategoryRequest;
use App\Http\Requests\UpdateCategoryRequest;
use App\Models\Category;
use Illuminate\Http\RedirectResponse;
use Illuminate\View\View;

class CategoryController extends Controller
{
    public function index(): View
    {
        $categories = Category::withCount([
            'contents',
            'contents as published_count' => fn ($q) => $q->where('status', 'published'),
        ])
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get();

        return view('categories.index', compact('categories'));
    }

    public function store(StoreCategoryRequest $request): RedirectResponse
    {
        $data = $request->validated();
        $data['slug'] = ! empty($data['slug'])
            ? Category::generateUniqueSlug($data['slug'])
            : Category::generateUniqueSlug($data['name']);
        $data['is_active'] = $request->boolean('is_active', true);
        $data['sort_order'] = (int) ($data['sort_order'] ?? 0);
        $data['icon'] = $data['icon'] ?: 'layers';

        $category = Category::create($data);

        return redirect()
            ->route('categories.index')
            ->with('success', "Category “{$category->name}” created.");
    }

    public function update(UpdateCategoryRequest $request, Category $category): RedirectResponse
    {
        $data = $request->validated();
        $data['slug'] = ! empty($data['slug'])
            ? Category::generateUniqueSlug($data['slug'], $category->id)
            : Category::generateUniqueSlug($data['name'], $category->id);
        $data['is_active'] = $request->boolean('is_active');
        $data['sort_order'] = (int) ($data['sort_order'] ?? 0);
        $data['icon'] = $data['icon'] ?: 'layers';

        $category->update($data);

        return redirect()
            ->route('categories.index')
            ->with('success', "Category “{$category->name}” updated.");
    }

    public function destroy(Category $category): RedirectResponse
    {
        if ($category->contents()->exists()) {
            return redirect()
                ->route('categories.index')
                ->with('error', "Cannot delete “{$category->name}” while content records are assigned to it.");
        }

        $name = $category->name;
        $category->delete();

        return redirect()
            ->route('categories.index')
            ->with('success', "Category “{$name}” deleted.");
    }
}
