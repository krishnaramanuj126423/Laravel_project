<?php

namespace App\Http\Controllers;

use App\Http\Requests\StoreContentRequest;
use App\Http\Requests\UpdateContentRequest;
use App\Models\Category;
use App\Models\Content;
use App\Models\WorkflowLog;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Storage;
use Illuminate\View\View;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ContentController extends Controller
{
    public function index(Request $request): View
    {
        $filters = $request->only(['search', 'status', 'category_id', 'client_website_id', 'content_type', 'featured', 'sort', 'view']);

        $query = Content::with(['category', 'clientWebsite', 'author', 'reviewer'])
            ->filter($filters);

        $sort = $filters['sort'] ?? 'latest';
        match ($sort) {
            'title_asc' => $query->orderBy('title'),
            'views_desc' => $query->orderByDesc('views_count'),
            'order_asc' => $query->orderBy('sort_order')->latest('updated_at'),
            'oldest' => $query->oldest('created_at'),
            default => $query->latest('updated_at'),
        };

        $contents = $query->paginate(9)->withQueryString();
        $categories = Category::orderBy('sort_order')->orderBy('name')->get();

        $statusCounts = [
            'all' => Content::count(),
            Content::STATUS_PUBLISHED => Content::where('status', Content::STATUS_PUBLISHED)->count(),
            Content::STATUS_APPROVED => Content::where('status', Content::STATUS_APPROVED)->count(),
            Content::STATUS_IN_REVIEW => Content::where('status', Content::STATUS_IN_REVIEW)->count(),
            Content::STATUS_DRAFT => Content::where('status', Content::STATUS_DRAFT)->count(),
            Content::STATUS_ARCHIVED => Content::where('status', Content::STATUS_ARCHIVED)->count(),
        ];

        $viewMode = in_array($filters['view'] ?? 'grid', ['grid', 'table'], true)
            ? ($filters['view'] ?? 'grid')
            : 'grid';

        return view('contents.index', compact('contents', 'categories', 'filters', 'statusCounts', 'viewMode'));
    }

    public function create(): View
    {
        $categories = Category::active()->orderBy('sort_order')->orderBy('name')->get();
        $clientWebsites = \App\Models\ClientWebsite::orderBy('website_name')->get();
        $content = new Content([
            'content_type' => 'page',
            'status' => Content::STATUS_DRAFT,
            'gradient_preset' => 'indigo-aurora',
            'sort_order' => 0,
        ]);

        return view('contents.create', compact('categories', 'clientWebsites', 'content'));
    }

    public function store(StoreContentRequest $request): RedirectResponse
    {
        $data = $request->validated();
        $data['author_id'] = Auth::id();
        $data['slug'] = ! empty($data['slug'])
            ? Content::generateUniqueSlug($data['slug'])
            : Content::generateUniqueSlug($data['title']);
        $data['is_featured'] = $request->boolean('is_featured');
        $data['sort_order'] = (int) ($data['sort_order'] ?? 0);

        if ($request->hasFile('featured_image')) {
            $data['featured_image'] = $request->file('featured_image')->store('contents', 'public');
        }

        if ($data['status'] === Content::STATUS_IN_REVIEW) {
            $data['submitted_at'] = now();
        } elseif ($data['status'] === Content::STATUS_APPROVED) {
            $data['approved_at'] = now();
            $data['reviewed_by'] = Auth::id();
        } elseif ($data['status'] === Content::STATUS_PUBLISHED) {
            $data['submitted_at'] = now();
            $data['approved_at'] = now();
            $data['published_at'] = now();
            $data['reviewed_by'] = Auth::id();
        }

        $content = Content::create($data);

        WorkflowLog::create([
            'content_id' => $content->id,
            'user_id' => Auth::id(),
            'from_status' => null,
            'to_status' => $content->status,
            'action' => 'created',
            'note' => 'Created new website content record via ContentController.',
        ]);

        return redirect()
            ->route('contents.show', $content)
            ->with('success', "“{$content->title}” has been created successfully.");
    }

    public function show(Content $content): View
    {
        $content->load(['category', 'author', 'reviewer', 'workflowLogs.user']);

        return view('contents.show', compact('content'));
    }

    public function edit(Content $content): View
    {
        $categories = Category::orderBy('sort_order')->orderBy('name')->get();
        $clientWebsites = \App\Models\ClientWebsite::orderBy('website_name')->get();

        return view('contents.edit', compact('content', 'categories', 'clientWebsites'));
    }

    public function update(UpdateContentRequest $request, Content $content): RedirectResponse
    {
        $oldStatus = $content->status;
        $data = $request->validated();
        $data['slug'] = ! empty($data['slug'])
            ? Content::generateUniqueSlug($data['slug'], $content->id)
            : Content::generateUniqueSlug($data['title'], $content->id);
        $data['is_featured'] = $request->boolean('is_featured');
        $data['sort_order'] = (int) ($data['sort_order'] ?? 0);

        if ($request->boolean('remove_image') && $content->featured_image) {
            if (! str_starts_with($content->featured_image, 'http')) {
                Storage::disk('public')->delete($content->featured_image);
            }
            $data['featured_image'] = null;
        }

        if ($request->hasFile('featured_image')) {
            if ($content->featured_image && ! str_starts_with($content->featured_image, 'http')) {
                Storage::disk('public')->delete($content->featured_image);
            }
            $data['featured_image'] = $request->file('featured_image')->store('contents', 'public');
        }

        if ($data['status'] === Content::STATUS_PUBLISHED && ! $content->published_at) {
            $data['published_at'] = now();
            $data['reviewed_by'] = $content->reviewed_by ?: Auth::id();
        } elseif ($data['status'] === Content::STATUS_APPROVED && ! $content->approved_at) {
            $data['approved_at'] = now();
            $data['reviewed_by'] = Auth::id();
        } elseif ($data['status'] === Content::STATUS_IN_REVIEW && ! $content->submitted_at) {
            $data['submitted_at'] = now();
        }

        unset($data['remove_image']);
        $content->update($data);

        WorkflowLog::create([
            'content_id' => $content->id,
            'user_id' => Auth::id(),
            'from_status' => $oldStatus,
            'to_status' => $content->status,
            'action' => 'updated',
            'note' => $oldStatus !== $content->status
                ? "Record updated and status shifted from {$oldStatus} to {$content->status}."
                : 'Content details, metadata, or styling updated.',
        ]);

        return redirect()
            ->route('contents.show', $content)
            ->with('success', "“{$content->title}” has been updated.");
    }

    public function destroy(Content $content): RedirectResponse
    {
        $title = $content->title;

        if ($content->featured_image && ! str_starts_with($content->featured_image, 'http')) {
            Storage::disk('public')->delete($content->featured_image);
        }

        $content->delete();

        return redirect()
            ->route('contents.index')
            ->with('success', "“{$title}” was permanently deleted.");
    }

    public function export(Request $request): StreamedResponse
    {
        $filters = $request->only(['search', 'status', 'category_id', 'content_type', 'featured']);
        $records = Content::with(['category', 'author'])
            ->filter($filters)
            ->orderByDesc('updated_at')
            ->get();

        $filename = 'prismcms-website-contents-' . now()->format('Y-m-d-His') . '.csv';

        return response()->streamDownload(function () use ($records) {
            $handle = fopen('php://output', 'w');
            fputcsv($handle, [
                'ID',
                'Title',
                'Slug',
                'Category',
                'Type',
                'Status',
                'Featured',
                'Views',
                'Read Time (min)',
                'Author',
                'Published At',
                'Updated At',
            ]);

            foreach ($records as $item) {
                fputcsv($handle, [
                    $item->id,
                    $item->title,
                    $item->slug,
                    $item->category?->name ?? '',
                    $item->type_label,
                    $item->status_meta['label'],
                    $item->is_featured ? 'Yes' : 'No',
                    $item->views_count,
                    $item->read_time_minutes,
                    $item->author?->name ?? '',
                    $item->published_at?->toDateTimeString() ?? '',
                    $item->updated_at?->toDateTimeString() ?? '',
                ]);
            }

            fclose($handle);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }
}
