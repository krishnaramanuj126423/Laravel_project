<?php

namespace App\Http\Controllers;

use App\Models\Category;
use App\Models\Content;
use Illuminate\Http\Request;
use Illuminate\View\View;

class PublicSiteController extends Controller
{
    public function home(Request $request): View
    {
        $heroContent = Content::published()
            ->with(['category', 'author'])
            ->where('content_type', 'hero')
            ->orderByDesc('is_featured')
            ->orderBy('sort_order')
            ->latest('published_at')
            ->first();

        $categories = Category::active()
            ->withCount(['contents as published_count' => fn ($q) => $q->where('status', Content::STATUS_PUBLISHED)])
            ->orderBy('sort_order')
            ->get();

        $activeCategory = $request->string('category')->toString();
        $search = $request->string('q')->toString();

        $contents = Content::published()
            ->with(['category', 'author'])
            ->when($heroContent && ! $activeCategory && ! $search, fn ($q) => $q->where('id', '!=', $heroContent->id))
            ->when($activeCategory, fn ($q) => $q->whereHas('category', fn ($sub) => $sub->where('slug', $activeCategory)))
            ->when($search, function ($q) use ($search) {
                $q->where(function ($sub) use ($search) {
                    $sub->where('title', 'like', "%{$search}%")
                        ->orWhere('subtitle', 'like', "%{$search}%")
                        ->orWhere('excerpt', 'like', "%{$search}%")
                        ->orWhere('tags', 'like', "%{$search}%");
                });
            })
            ->orderByDesc('is_featured')
            ->orderBy('sort_order')
            ->latest('published_at')
            ->paginate(9)
            ->withQueryString();

        $stats = [
            'published' => Content::published()->count(),
            'categories' => Category::active()->count(),
            'views' => (int) Content::published()->sum('views_count'),
        ];

        return view('public.home', compact('heroContent', 'categories', 'contents', 'stats', 'activeCategory', 'search'));
    }

    public function show(string $slug): View
    {
        $content = Content::published()
            ->with(['category', 'author', 'reviewer'])
            ->where('slug', $slug)
            ->firstOrFail();

        $content->increment('views_count');

        $related = Content::published()
            ->with(['category', 'author'])
            ->where('id', '!=', $content->id)
            ->where('category_id', $content->category_id)
            ->orderByDesc('is_featured')
            ->latest('published_at')
            ->take(3)
            ->get();

        if ($related->count() < 3) {
            $extras = Content::published()
                ->with(['category', 'author'])
                ->where('id', '!=', $content->id)
                ->whereNotIn('id', $related->pluck('id'))
                ->latest('published_at')
                ->take(3 - $related->count())
                ->get();
            $related = $related->concat($extras);
        }

        return view('public.show', compact('content', 'related'));
    }
}
