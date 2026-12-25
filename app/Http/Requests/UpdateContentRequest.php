<?php

namespace App\Http\Requests;

use App\Models\Content;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateContentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $contentId = $this->route('content')?->id;

        return [
            'title' => ['required', 'string', 'min:3', 'max:180'],
            'slug' => [
                'nullable',
                'string',
                'max:200',
                'regex:/^[a-z0-9-]+$/',
                Rule::unique('contents', 'slug')->ignore($contentId),
            ],
            'subtitle' => ['nullable', 'string', 'max:240'],
            'category_id' => ['required', 'exists:categories,id'],
            'client_website_id' => ['nullable', 'exists:client_websites,id'],
            'content_type' => ['required', Rule::in(array_keys(Content::TYPES))],
            'status' => ['required', Rule::in(array_keys(Content::STATUSES))],
            'excerpt' => ['nullable', 'string', 'max:600'],
            'body' => ['required', 'string', 'min:10'],
            'featured_image' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp,gif', 'max:4096'],
            'remove_image' => ['nullable', 'boolean'],
            'gradient_preset' => ['required', Rule::in(array_keys(Content::GRADIENT_PRESETS))],
            'tags' => ['nullable', 'string', 'max:255'],
            'seo_title' => ['nullable', 'string', 'max:180'],
            'seo_description' => ['nullable', 'string', 'max:320'],
            'is_featured' => ['nullable', 'boolean'],
            'sort_order' => ['nullable', 'integer', 'min:0', 'max:9999'],
        ];
    }

    public function messages(): array
    {
        return [
            'slug.regex' => 'The URL slug may only contain lowercase letters, numbers, and hyphens.',
            'category_id.required' => 'Please assign a content category.',
        ];
    }
}
