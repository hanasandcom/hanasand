package main

import (
	"context"
	"github.com/hashicorp/terraform-plugin-sdk/v2/helper/schema"
	"io"
	"net/http"
	"strings"
	"testing"
)

type transport func(*http.Request) (*http.Response, error)

func (f transport) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }
func TestProvider(t *testing.T) {
	p := provider()
	if err := p.InternalValidate(); err != nil {
		t.Fatal(err)
	}
	r := p.ResourcesMap["hanasand_delivery"]
	data := schema.TestResourceDataRaw(t, r.Schema, map[string]any{"vm": "app", "branch": "main", "environment": "staging", "port": 3000, "health_path": "/ready"})
	state := "null"
	c := api{&http.Client{Transport: transport(func(req *http.Request) (*http.Response, error) {
		if req.Header.Get("Authorization") != "Bearer fixture" {
			t.Fatal("authorization missing")
		}
		if req.Method == "PUT" {
			b, _ := io.ReadAll(req.Body)
			state = string(b)
		}
		if req.Method == "DELETE" {
			state = "null"
		}
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(`{"vm":"app","branch":"main","environment":"staging","config":` + state + "}"))}, nil
	})}, "fixture"}
	for _, method := range []string{"PUT", "GET", "DELETE"} {
		if errs := syncConfig(context.Background(), data, c, method); errs.HasError() {
			t.Fatal(errs)
		}
		if (method == "DELETE") != (data.Id() == "") {
			t.Fatal("incorrect state")
		}
	}
}
